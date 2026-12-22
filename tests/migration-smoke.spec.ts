import { expect, test } from '@playwright/test';

test.describe('astro v6 migration smoke', () => {
  test('core routes render', async ({ page }) => {
    for (const route of ['/', '/blog/', '/projects/']) {
      const response = await page.goto(route, { waitUntil: 'networkidle' });
      expect(response?.ok(), `${route} should return success`).toBeTruthy();
      await expect(page.locator('#main-content')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
    }
  });

  test('blog detail routes resolve from index links', async ({ page }) => {
    await page.goto('/blog/', { waitUntil: 'networkidle' });

    const postLink = page.locator('[data-writing-list] article h3 a').first();
    test.skip((await postLink.count()) === 0, 'No blog links found on /blog/');

    const href = await postLink.getAttribute('href');
    expect(href).toBeTruthy();
    await postLink.click();
    // ClientRouter swaps the page in place; networkidle can settle before the URL updates.
    await page.waitForURL((url) => url.pathname === href);

    expect(page.url()).toContain('/blog/');
    await expect(page.locator('article').first()).toBeVisible();
  });
  test('RAG article images load as SVG assets', async ({ page }) => {
    await page.goto('/blog/rag-vs-long-context', { waitUntil: 'networkidle' });

    const imageAlts = [
      'RAG vs long context hero',
      'Long context: everything goes into one prompt',
      'RAG: retrieve only relevant passages',
    ];

    for (const alt of imageAlts) {
      const image = page.locator('article img[alt="' + alt + '"]');
      await expect(image).toHaveCount(1);
      const src = await image.getAttribute('src');
      expect(src, alt + ' should have a source URL').toBeTruthy();
      expect(src, alt + ' should not use Astro image optimization for SVG').not.toContain('/_image');
      await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
  });

  test('blog index shows non-zero published pieces', async ({ page }) => {
    await page.goto('/blog/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/\d+\s+published pieces/i)).toBeVisible();
    await expect(page.getByText(/^0\s+published pieces$/i)).toHaveCount(0);
  });

  test('blog archive pagination preserves keyboard focus and hides exhausted controls', async ({ page }) => {
    await page.goto('/blog/', { waitUntil: 'networkidle' });
    const rows = page.locator('[data-writing-list] [data-post-card]:not([hidden])');
    const total = await page.locator('[data-post-card]').count();
    const loadMore = page.locator('[data-load-more]');
    const loadMoreRow = page.locator('.load-more-row');
    expect(total).toBeGreaterThan(24);
    await expect(rows).toHaveCount(12);

    let shown = 12;
    while (shown < total) {
      const firstNew = shown;
      await loadMore.focus();
      await page.keyboard.press('Enter');
      shown = Math.min(shown + 12, total);
      await expect(rows).toHaveCount(shown);
      await expect(page.locator('[data-result-count]')).toHaveText(String(shown));
      await expect(rows.nth(firstNew).locator('h3 a')).toBeFocused({ timeout: 3000 });
    }
    await expect(loadMoreRow).toBeHidden();
    await expect(page.locator('[data-result-total]')).toHaveText(String(total));

    await page.locator('#blog-search').fill('zzzz-no-match');
    await expect(page.locator('[data-empty-state]')).toBeVisible();
    await expect(rows).toHaveCount(0);
    await expect(loadMoreRow).toBeHidden();
    await page.locator('[data-filter-reset]').click();
    await expect(rows).toHaveCount(12);
    await expect(loadMoreRow).toBeVisible();
  });

  test('blog filters hydrate from URL query params', async ({ page }) => {
    await page.goto('/blog/?q=astro&sort=title&order=asc', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#blog-search')).toHaveValue('astro');
    await expect(page.locator('[data-filter-sort]')).toHaveValue('title-asc');
  });

  test('blog theme links from retired tag pages select the matching theme', async ({ page }) => {
    await page.goto('/blog/?theme=architecture', { waitUntil: 'domcontentloaded' });
    const chip = page.locator('[data-theme-value="architecture"]');
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-archive-intro]')).toBeHidden();
    await expect(page.locator('[data-filter-reset]')).toBeVisible();
    await page.locator('[data-filter-reset]').click();
    await expect(page.locator('[data-theme-value="all"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/blog\/?$/);
    await expect(page.locator('[data-filter-tag]')).toBeHidden();
  });

  test('blog offers eight topics that filter the archive', async ({ page }) => {
    await page.goto('/blog/', { waitUntil: 'networkidle' });
    // "All topics", eight topics, and nothing else until a tag link or saved post adds a chip.
    await expect(page.locator('[data-filter-themes] button:visible')).toHaveCount(9);

    const career = page.locator('[data-theme-value="Career"]');
    await career.click();
    await expect(career).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/theme=Career/);
    const count = await career.locator('.theme-chip__count').textContent();
    await expect(page.locator('[data-result-total]')).toHaveText(count ?? '');
  });

  test('a one-post series shows no series box', async ({ page }) => {
    await page.goto('/blog/agent-bill-is-steps-times-context/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-series-rail]')).toHaveCount(0);
    await page.goto('/blog/testing-ai-agent-actions/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-series-rail]')).toHaveCount(1);
  });
  test('archive filter keeps a single closing rule and visible focus', async ({ page }) => {
    await page.goto('/blog/?q=astro', { waitUntil: 'domcontentloaded' });

    const visibleRows = page.locator('.writing-list article:not([hidden])');
    await expect(visibleRows).not.toHaveCount(0);
    await expect(page.locator('.writing-list')).toHaveCSS('border-bottom-width', '0px');
    await expect(visibleRows.last()).toHaveCSS('border-bottom-width', '1px');

    const search = page.locator('#blog-search');
    await search.focus();
    await expect(search).toHaveCSS('outline-style', 'solid');
  });

  test('blog filter reinitializes after client-side navigation', async ({ page }) => {
    const navigateViaNav = async (href: '/' | '/blog/') => {
      // Home is the brand link; it is no longer a separate primary-nav item.
      if (href === '/') {
        await page.locator('.site-nav__brand').click();
        return;
      }
      const desktopLink = page.locator(`.site-nav__links a[href="${href}"]:visible`).first();

      if (await desktopLink.count()) {
        await desktopLink.click();
      } else {
        await page.locator('[data-mobile-toggle]').click();
        await page.locator(`[data-mobile-panel] a[href="${href}"]`).click();
      }
    };

    await page.goto('/');
    await navigateViaNav('/blog');
    await expect(page).toHaveURL(/\/blog\/?$/);
    const search = page.locator('#blog-search');
    await search.fill('zzzz-no-match');
    await expect(page.locator('[data-result-count]')).toHaveText('0');

    await navigateViaNav('/');
    await expect(page).toHaveURL(/\/$/);
    await navigateViaNav('/blog');
    await expect(page).toHaveURL(/\/blog\/?$/);

    await page.locator('#blog-search').fill('zzzz-no-match');
    await expect(page.locator('[data-result-count]')).toHaveText('0');
  });

  test('blog read links expose post-specific names and touch targets', async ({ page }) => {
    await page.goto('/blog/', { waitUntil: 'domcontentloaded' });

    const readLink = page.locator('.writing-list__footer a').first();
    await expect(readLink).toHaveAttribute('aria-label', /Read “.+”/);
    await expect(readLink).toHaveCSS('min-height', '44px');
  });
  test('reactions reject unknown post ids before Redis access', async ({ request }) => {
    const response = await request.get('/api/reactions?postId=not-a-published-post');
    expect(response.status()).toBe(404);
  });

  test('article pages do not load disabled Giscus comments', async ({ page }) => {
    await page.goto('/blog/zero-downtime-database-migration-at-scale/', {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.locator('[data-comment-id]')).toHaveCount(0);
    await expect(page.locator('iframe[src*="giscus.app"]')).toHaveCount(0);
  });

  test('rss and sitemap return xml', async ({ request }) => {
    const rss = await request.get('/rss.xml');
    expect(rss.ok()).toBeTruthy();
    expect(rss.headers()['content-type'] || '').toContain('xml');
    expect(await rss.text()).toContain('<rss');

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.ok()).toBeTruthy();
    expect(sitemap.headers()['content-type'] || '').toContain('xml');
    expect(await sitemap.text()).toContain('<urlset');
  });

  test('PWA icons and legacy tag links resolve', async ({ request }) => {
    for (const icon of ['/images/icon-192.png', '/images/icon-512.png']) {
      expect((await request.get(icon)).ok(), `${icon} should return success`).toBeTruthy();
    }

    for (const [path, theme] of [
      ['/blog/tag/openai', 'OpenAI'],
      ['/blog/tag/architecture', 'architecture'],
      ['/blog/tag/microfrontend', 'Microfrontend'],
      ['/blog/tag/microservice', 'microservice'],
    ]) {
      const tag = await request.get(path, { maxRedirects: 0 });
      // `public/_redirects` is served by Workers assets only; astro dev answers 404.
      const assetsServed = !/localhost|127\.0\.0\.1/.test(String(test.info().project.use.baseURL));
      if (assetsServed) {
        expect(tag.status(), `${path} should redirect`).toBe(301);
        expect(tag.headers().location).toBe(`/blog?theme=${theme}`);
      }
    }
  });

  test('legacy /twitter-image and /opengraph-image routes are gone', async ({ request }) => {
    // Both used to be prerendered per-page static files under `output: 'server'` +
    // @astrojs/cloudflare, which cannot serve them correctly (an extensionless PNG with no
    // Content-Type, and an HTML meta-refresh page where an image was expected, respectively).
    // They're removed now; a 301 to /og/default.png for any old share still pointing at them is
    // implemented via public/_redirects, a Cloudflare-edge mechanism the Astro dev server this
    // suite runs against does not process — that coverage lives in scripts/verify-og.mjs
    // (checkRedirectsFile) against the real built dist/client/_redirects, plus the manual curl
    // checks in the deploy runbook. Here we only confirm the routes no longer exist as pages.
    for (const path of ['/twitter-image', '/opengraph-image']) {
      const response = await request.get(path, { maxRedirects: 0 });
      // Dev server: 404. Wrangler preview applies dist/client/_redirects: 301 to the default card.
      if (response.status() === 301) {
        expect(new URL(response.headers().location ?? '', 'http://x').pathname).toBe('/og/default.png');
      } else {
        expect(response.status(), `${path} should not resolve as a page`).toBe(404);
      }
    }
  });

  test('service worker artifact available', async ({ request }) => {
    const sw = await request.get('/sw.js');
    expect(sw.ok()).toBeTruthy();
    expect(sw.headers()['content-type'] || '').toContain('javascript');
  });
});
