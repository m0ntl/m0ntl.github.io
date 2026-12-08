import { expect, test, type Page } from '@playwright/test';

async function ready(page: Page, hash = '#/') {
  await page.goto(`/${hash}`);
  await expect(resultsHeading(page)).toBeVisible();
}

const resultsHeading = (page: Page) => page.getByRole('heading', { level: 2, name: 'Services', exact: true });

// The visible result count; the sr-only live region repeats the text after a delay, so exclude it.
const resultCount = (page: Page, text: RegExp) => page.locator('p:not([role="status"])').filter({ hasText: text });

async function openSearch(page: Page) {
  await page.getByRole('button', { name: 'Open search' }).click();
  const input = page.getByLabel('Search services');
  await expect(input).toBeFocused();
  return input;
}

test.describe('first screen', () => {
  test('1440 × 900: the search icon and the whole first tile row are visible; no statistics on the dashboard', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    await expect(page.getByRole('button', { name: 'Open search' })).toBeInViewport();
    const first = page.locator('a.tile').first();
    const box = (await first.boundingBox())!;
    const rowTop = box.y;
    const rowTiles = page.locator('section[data-group] [role="row"]').first().locator('a.tile');
    for (const t of await rowTiles.all()) {
      const b = (await t.boundingBox())!;
      expect(b.y).toBeCloseTo(rowTop, 0);
      expect(b.y + b.height).toBeLessThanOrEqual(900);
    }
    await expect(page.locator('#summary-heading')).toHaveCount(0);
    await expect(page.getByRole('meter', { name: 'Scoring coverage' })).toHaveCount(0);
    await expect(page.locator('text=Independent community project >> visible=true').first()).toBeVisible();
  });

  test('320 × 568: search is visible without scrolling and the page does not scroll horizontally', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await ready(page);
    await expect(page.getByRole('button', { name: 'Open search' })).toBeInViewport();
    await expect(await openSearch(page)).toBeInViewport();
    await expect(page.locator('text=Independent community project >> visible=true').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const width of [320, 375, 640, 768, 1024, 1280]) {
    test(`no horizontal page scrolling at ${width}px (incl. 200 %/400 % zoom equivalents)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await ready(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await page.goto('/#/services/azure-local');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('search and details', () => {
  test('/ opens and focuses search; a query keeps matching tiles and highlights the match; selecting opens the docked panel', async ({ page }) => {
    await ready(page);
    await page.keyboard.press('/');
    await expect(page.getByLabel('Search services')).toBeFocused();
    await page.keyboard.type('front');
    await expect(page.locator('a.tile[data-service-id="azure-front-door"]').first()).toBeVisible();
    await expect(page.locator('a.tile[data-service-id="azure-front-door"] mark').first()).toHaveText(/front/i);
    await expect(page.getByLabel('Search services')).toBeFocused();
    await page.locator('a.tile[data-service-id="azure-front-door"]').first().click();
    const panel = page.getByRole('complementary', { name: 'Assessment: Azure Front Door' });
    await expect(panel.getByRole('heading', { level: 2, name: 'Azure Front Door' })).toBeVisible();
    await expect(panel.getByText(/Score based on 1 of 4 relevant endpoints; remaining endpoints unscored/)).toBeVisible();
    expect(page.url()).toContain('#/services/azure-front-door?q=front');
  });

  test('Enter in search opens the only match', async ({ page }) => {
    await ready(page);
    await (await openSearch(page)).fill('Azure Kubernetes Service (AKS)');
    await expect(resultCount(page, /Showing 1 of 188 services/)).toBeVisible();
    await page.getByLabel('Search services').press('Enter');
    await expect(page.getByRole('heading', { name: 'Azure Kubernetes Service (AKS)', level: 2 })).toBeVisible();
  });

  test('search edits replace history; Back returns to the previous page', async ({ page }) => {
    await page.goto('/#/about');
    await page.getByRole('link', { name: 'Services', exact: true }).first().click();
    await expect(resultsHeading(page)).toBeVisible();
    await (await openSearch(page)).pressSequentially('front');
    await expect(page).toHaveURL(/q=front/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/about$/);
  });

  test('filters round-trip through the URL and survive a reload', async ({ page }) => {
    await ready(page);
    await page.locator('#side-score-unknown').click();
    await expect(page).toHaveURL(/score=unknown/);
    await page.getByRole('button', { name: /View options/ }).click();
    await page.getByRole('radio', { name: 'Compact' }).click();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/density=compact/);
    await page.reload();
    await expect(page.locator('#side-score-unknown')).toBeChecked();
    await expect(page.getByRole('button', { name: /Remove filter Score: Unknown/ })).toBeVisible();
    await expect(page.locator('.heatmap')).toHaveAttribute('data-density', 'compact');
  });

  test('keyboard grid navigation, open with Enter, Escape returns focus to the exact duplicated tile', async ({ page }) => {
    await ready(page);
    // App Configuration is listed in four categories; open it from its second listing.
    const tiles = page.locator('a.tile[data-service-id="app-configuration"]');
    expect(await tiles.count()).toBeGreaterThan(1);
    const second = tiles.nth(1);
    const key = await second.getAttribute('data-tile-key');
    await second.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'App Configuration' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator(`a.tile[data-tile-key="${key}"]`)).toBeFocused();

    const grid = page.getByRole('grid').first();
    const firstTile = grid.locator('a.tile').first();
    await firstTile.focus();
    await page.keyboard.press('ArrowRight');
    await expect(grid.locator('a.tile').nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(grid.locator('a.tile').last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(firstTile).toBeFocused();
  });

  test('Previous/Next traverse the filtered list and [ ] shortcuts work', async ({ page }) => {
    await ready(page, '#/?score=5,3&sort=name-asc');
    await page.locator('a.tile').first().click();
    await expect(page.getByText(/Service 1 of 13/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Previous/ })).toBeDisabled();
    await page.getByRole('button', { name: /Next/ }).click();
    await expect(page.getByText(/Service 2 of 13/)).toBeVisible();
    await page.locator('body').press('[');
    await expect(page.getByText(/Service 1 of 13/)).toBeVisible();
  });

  test('direct load and refresh of a service URL render a standalone assessment', async ({ page }) => {
    await page.goto('/#/services/virtual-machines?endpoint=nope');
    await expect(page.getByRole('heading', { level: 1, name: 'Virtual Machines' })).toBeVisible();
    await expect(page.getByText(/does not exist for Virtual Machines/)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Virtual Machines' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to services' }).first().click();
    await expect(resultsHeading(page)).toBeVisible();
  });

  test('provider link outside the current results, then back to the originating assessment', async ({ page }) => {
    await ready(page, '#/?q=managed%20rule%20sets');
    await page.locator('a.tile[data-service-id="azure-web-application-firewall"]').first().click();
    const panel = page.getByRole('complementary');
    await panel.getByRole('button', { name: 'Expand all' }).click().catch(() => {});
    await panel.getByRole('link', { name: 'Azure Front Door' }).first().click();
    await expect(panel.getByRole('heading', { level: 2, name: 'Azure Front Door' })).toBeVisible();
    await expect(panel.getByText(/Outside current results/)).toBeVisible();
    await panel.getByRole('button', { name: 'Back to results' }).first().click();
    await expect(panel.getByRole('heading', { level: 2, name: /Web Application Firewall/ })).toBeVisible();
  });

  test('a cited source opens in a new tab', async ({ page }) => {
    await page.goto('/#/services/azure-front-door');
    const link = page.locator('article a[target="_blank"]', { hasText: 'TLS key exchange policy' }).first();
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link).toHaveAttribute('href', /^https:\/\/learn\.microsoft\.com\//);
  });
});

test.describe('search toggle and statistics', () => {
  test('Escape clears, then closes search and returns focus to the icon', async ({ page }) => {
    await ready(page);
    const input = await openSearch(page);
    await input.fill('front');
    await expect(resultCount(page, /Showing \d+ of 188 services/)).toBeVisible();
    await input.press('Escape');
    await expect(input).toHaveValue('');
    await expect(resultCount(page, /Showing \d+ of 188 services/)).toHaveCount(0);
    await input.press('Escape');
    await expect(page.getByLabel('Search services')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open search' })).toBeFocused();
  });

  test('a statistic on the Statistics page opens the filtered services', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('link', { name: 'Statistics', exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible();
    await expect(page.getByRole('meter', { name: 'Scoring coverage' })).toBeVisible();
    await page.getByRole('link', { name: /Requiring configuration/ }).click();
    await expect(page).toHaveURL(/#\/\?score=(4,3|3,4)$/);
    await expect(page.getByRole('button', { name: /Remove filter Score: 3/ })).toBeVisible();
    await expect(resultCount(page, /Showing 10 of 188 services/)).toBeVisible();
  });
});

test.describe('mobile filters drawer', () => {
  test('Cancel discards the draft; Apply commits and returns focus to Filters', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await ready(page);
    await page.getByRole('button', { name: /^Filters/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Filters' });
    await dialog.getByLabel(/^3 · Significant config/).click();
    await expect(dialog.getByRole('button', { name: /Show 10 services/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page).not.toHaveURL(/score=/);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await dialog.getByLabel(/^3 · Significant config/).click();
    await page.keyboard.press('Escape');
    await expect(page).not.toHaveURL(/score=/);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await dialog.getByLabel(/^3 · Significant config/).click();
    await dialog.getByRole('button', { name: /Show 10 services/ }).click();
    await expect(page).toHaveURL(/score=3/);
    await expect(page.getByRole('button', { name: /^Filters/ })).toBeFocused();
  });

  test('categories collapse while browsing but search reveals matches', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await ready(page);
    await expect(page.locator('a.tile')).toHaveCount(0);
    await (await openSearch(page)).fill('front door');
    await expect(page.locator('a.tile[data-service-id="azure-front-door"]').first()).toBeVisible();
    await page.getByLabel('Search services').fill('');
    await expect(page.locator('a.tile')).toHaveCount(0);
  });
});
