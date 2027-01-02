import { expect, test } from '@playwright/test';

const smokeRoutes = [
  '/',
  '/projects/',
  '/blog/',
  '/resume/',
  '/contact-me/',
  '/about/',
  '/services/',
  '/uses/',
  '/videos/',
];

test.describe('portfolio smoke', () => {
  test('security discovery serves a current RFC 9116 document and canonical redirect', async ({ request }) => {
    const response = await request.get('/.well-known/security.txt');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    const body = await response.text();
    expect(body).toMatch(/^Contact: mailto:/m);
    expect(body).toContain('Canonical: https://piyushmehta.com/.well-known/security.txt');
    expect(Date.parse(body.match(/^Expires:\s*(\S+)/m)?.[1] ?? '')).toBeGreaterThan(Date.now());
    const head = await request.head('/.well-known/security.txt');
    expect(head.status()).toBe(200);
    expect(head.headers()['content-type']).toContain('text/plain');
    const redirect = await request.get('/security.txt', { maxRedirects: 0 });
    expect(redirect.status()).toBe(301);
    expect(redirect.headers().location).toMatch(/\/\.well-known\/security\.txt$/);
  });

  for (const route of smokeRoutes) {
    test(`${route} renders core page content`, async ({ page }) => {
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });

      expect(response?.ok(), `${route} should return a successful response`).toBeTruthy();
      await expect(page.locator('#main-content')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.locator('a[href^="https://os.piyushmehta.com"]')).toHaveCount(0);
      const workLink = page.getByLabel('Primary navigation').getByRole('link', { name: 'Work' });
      if (await workLink.isVisible()) {
        await expect(workLink).toBeVisible();
      } else {
        const menuToggle = page.getByRole('button', { name: 'Toggle menu' });
        await expect(menuToggle).toBeVisible();
        await menuToggle.click();
        await expect(page.locator('#mobile-panel').getByRole('link', { name: 'Work' })).toBeVisible();
      }
    });
  }

  test('home presents evidence and recent writing', async ({ page, request }) => {
    await page.route('**/api/conversions', (route) => route.fulfill({ status: 204 }));
    await page.route('**/api/reactions*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ like: 0, helpful: 0, insightful: 0, bookmark: 0 }),
      }),
    );

    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { level: 1, name: 'Piyush Mehta' })).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Selected work' }).getByRole('button', { name: 'Cadence' })
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Selected work' }).getByRole('button', { name: 'Understory' })
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Who made that call?' })).toBeVisible();
    await expect(page.locator('#scene')).toHaveAttribute('data-drawn', 'true');
    await expect(page.getByRole('heading', { name: 'Recent writing' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Selected systems' })).toHaveCount(0);

    const articles = page.getByRole('region', { name: 'Recent writing' }).getByRole('listitem');
    const articleLinks = articles.locator('h3 a');
    const hrefs = await articleLinks.evaluateAll((links) =>
      links.map((link) => link.getAttribute('href')).filter((href): href is string => Boolean(href))
    );
    const timestamps = await articles.locator('time[datetime]').evaluateAll((times) =>
      times.map((time) => Date.parse(time.getAttribute('datetime') ?? ''))
    );

    await expect(articles).toHaveCount(5);
    await expect(articleLinks).toHaveCount(5);
    expect(new Set(hrefs).size).toBe(5);
    expect(hrefs.every((href) => href.startsWith('/blog/'))).toBeTruthy();
    expect(timestamps).toHaveLength(5);
    expect(timestamps.every((timestamp) => Number.isFinite(timestamp))).toBeTruthy();
    expect(timestamps).toEqual([...timestamps].sort((a, b) => b - a));

    const firstTitle = await articles.first().getByRole('heading', { level: 3 }).textContent();
    const firstHref = hrefs[0];
    expect(firstHref).toBeTruthy();
    const trailingResponse = await request.get(`${firstHref!}/`);
    expect(trailingResponse.status()).toBe(200);
    await page.goto(firstHref!, { waitUntil: 'networkidle' });
    await expect(page.locator('main h1')).toHaveText(firstTitle?.trim() ?? '');
    expect(consoleErrors).toEqual([]);
  });

  test('resume exposes direct PDF downloads', async ({ page, request }) => {
    await page.goto('/resume/', { waitUntil: 'domcontentloaded' });

    const downloadLinks = page.getByRole('link', { name: 'Download resume as PDF' });
    await expect(downloadLinks).toHaveCount(2);
    await expect(downloadLinks.first()).toHaveAttribute('href', '/resume.pdf');
    await expect(downloadLinks.first()).toHaveAttribute('download', 'piyush-mehta-resume.pdf');

    const response = await request.get('/resume.pdf');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('FocusTube appears as a project and links to its technical article', async ({ page }) => {
    await page.goto('/projects/focustube', { waitUntil: 'domcontentloaded' });

    const focusTube = page.locator('article').filter({
      has: page.getByRole('heading', { name: 'FocusTube' }),
    });

    await expect(focusTube).toBeVisible();
    await expect(focusTube.getByText('TypeSafe Jev', { exact: true })).toBeVisible();
    await expect(focusTube.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/piyush97/focus-tube',
    );

    await focusTube.getByRole('link', { name: 'Technical article' }).click();
    await expect(page).toHaveURL(/\/blog\/building-focustube-typesafe-jev\/?$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Building FocusTube with TypeSafe Jev' }),
    ).toBeVisible();
  });

  test('work page presents curated case studies and engineering outcomes', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });

    await page.goto('/projects/', { waitUntil: 'networkidle' });

    await expect(
      page.getByRole('heading', { level: 1, name: 'Project library' })
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Case studies' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Case studies' }).getByRole('link', { name: /Cadence/ })).toHaveAttribute('href', '/projects/cadence');
    await expect(page.getByRole('link', { name: /profile-mcp/ })).toHaveAttribute('href', '/projects/profile-mcp');
    await expect(page.getByRole('link', { name: /Enterprise AI Workflows/ })).toHaveAttribute('href', '/projects/enterprise-ai-workflows');
    await expect(page.getByRole('link', { name: /Scalable Product Platform/ })).toHaveAttribute('href', '/projects/scalable-product-platform');
    await expect(page.getByText('Want the short version?')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
