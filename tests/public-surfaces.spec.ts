import { expect, test } from '@playwright/test';

const publicRoutes = ['/projects/', '/about/', '/contact-me/'];

test.describe('redesigned public surfaces', () => {
  for (const route of publicRoutes) {
    test(`${route} keeps one clear page thesis without horizontal overflow`, async ({ page }) => {
      for (const width of [320, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route, { waitUntil: 'networkidle' });

        await expect(page.locator('main h1')).toHaveCount(1);
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1
        );
        expect(hasOverflow, `${route} should not overflow at ${width}px`).toBe(false);
      }
    });
  }

  test('projects is a scannable case index that links to one page per case study', async ({ page }) => {
    await page.goto('/projects/', { waitUntil: 'networkidle' });

    const index = page.locator('[data-work-section="index"]');
    await expect(index.locator('a')).toHaveCount(14);
    await expect(page.locator('[data-case-record]')).toHaveCount(0);
    await expect(index.locator('a').first()).toHaveAttribute('href', '/projects/cadence');
    await expect(index.locator('.case-index__featured')).toHaveCount(3);

    await index.locator('a').first().click();
    await expect(page).toHaveURL(/\/projects\/cadence\/?$/);
    const record = page.locator('[data-case-record]');
    await expect(record).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Cadence' })).toBeVisible();
    await expect(record.getByRole('heading', { name: 'Problem' })).toBeVisible();
    await expect(record.getByRole('heading', { name: 'Approach' })).toBeVisible();
    await expect(record.getByRole('heading', { name: 'Outcomes' })).toBeVisible();
    await expect(record.getByRole('heading', { name: 'Stack' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'More case studies' }).getByRole('link', { name: /agentgate/ })).toHaveAttribute('href', '/projects/agentgate');
  });

  test('legacy #case-N links forward to the case study page', async ({ page }) => {
    for (const [number, slug] of [
      [1, 'indian-food-recommends'],
      [5, 'focustube'],
      [7, 'enterprise-ai-workflows'],
    ] as const) {
      await page.goto('/about/');
      await page.goto(`/projects/#case-${number}`);
      await expect(page).toHaveURL(new RegExp(`/projects/${slug}/?$`));
    }
  });

  test('about composes practice, evidence, proof, and writing in order', async ({ page }) => {
    await page.goto('/about/', { waitUntil: 'networkidle' });

    await expect(page.locator('a[href="/about"][aria-current="page"]')).toHaveCount(2);
    await expect(page.locator('[data-about-section="focus"] .focus-record')).toHaveCount(3);
    await expect(page.locator('[data-about-section="proof"] .proof-record')).toHaveCount(3);
    await expect(page.locator('.editorial-header')).toContainText('more than five years');
    const bdo = page.locator('.focus-record').filter({ hasText: 'BDO Canada' });
    await expect(bdo).toContainText('workflow efficiency by 30%');
    await expect(bdo).toContainText('vulnerabilities by 35%');
    await expect(page.locator('[data-about-section="speaking"]')).toContainText('1,500+ developers');
    await expect(page.locator('[data-about-section="proof"] a')).toHaveCount(3);
  });

  test('contact puts the form first and announces a successful submission', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/chat/session', route => route.fulfill({ json: { siteKey: 'test-public-key' } }));
    await page.route('https://challenges.cloudflare.com/**', route => route.fulfill({
      contentType: 'text/javascript',
      body: `window.turnstile={render:(el,o)=>{window.__cfCb=o.callback;return 'contact'},execute:()=>window.__cfCb('test-proof'),remove(){},reset(){}}`,
    }));
    await page.route('**/api/contact', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      })
    );

    await page.goto('/contact-me/', { waitUntil: 'networkidle' });

    const formSection = page.locator('[data-contact-section="form"]');
    const formPrecedesChannels = await formSection.evaluate((form) => {
      const channels = document.querySelector('[data-contact-section="channels"]');
      return Boolean(
        channels && form.compareDocumentPosition(channels) & Node.DOCUMENT_POSITION_FOLLOWING
      );
    });
    expect(formPrecedesChannels).toBe(true);

    const form = page.locator('#contact-form form');
    await expect(form).toBeVisible();
    await form.scrollIntoViewIfNeeded();
    await expect(page.locator('astro-island[component-url*="ContactForm"]:not([ssr])')).toBeAttached();
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('#cf-name')).toBeFocused();
    expect(errors).toEqual([]);

    await form.locator('#cf-name').fill('Test Reader');
    await form.locator('#cf-email').fill('reader@example.com');
    await form.locator('#cf-subject').fill('A useful conversation');
    await form.locator('#cf-message').fill('I would like to discuss a system with a clear outcome.');
    await form.locator('button[type="submit"]').click();

    await expect(page.getByRole('status').filter({ hasText: 'Message sent.' })).toBeVisible();
  });

  test('article masthead keeps the reading record coherent', async ({ page }) => {
    await page.goto('/blog/building-focustube-typesafe-jev/', { waitUntil: 'networkidle' });

    await expect(page.locator('[data-article-masthead]')).toHaveCount(1);
    const folio = page.locator('[data-article-masthead] .article-masthead__folio');
    await expect(folio.locator('img')).toBeVisible();
    const date = page.locator('.article-date-record time');
    await expect(folio.locator('time')).toHaveText((await date.textContent())!);
    await expect(folio.locator('time')).toHaveAttribute('datetime', (await date.getAttribute('datetime'))!);
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('.article-date-record')).toContainText(/Published|Updated/);
  });
});
