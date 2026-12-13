import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Frontend & UI/UX overhaul', () => {
  test('search is surfaced in navbar, footer, 404, and command palette shortcuts', async ({ page, isMobile }) => {
    await page.goto('/');

    // Navbar search trigger
    const navTrigger = page.locator('[data-search-trigger]');
    await expect(navTrigger).toBeVisible();
    await expect(navTrigger).toHaveAttribute('href', '/search');

    // Footer & 404 link to /search
    await expect(page.locator('footer nav a[href="/search"]')).toBeVisible();
    await page.goto('/nonexistent-ui-test');
    await expect(page.locator('main nav a[href="/search"]')).toBeVisible();

    if (!isMobile) {
      await page.goto('/');
      // '/' shortcut opens #command-palette
      await page.keyboard.press('/');
      const dialog = page.locator('#command-palette');
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.command-item[href="/blog"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      // Clicking navbar trigger opens #command-palette
      await navTrigger.click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });

  test('command palette hides static links while typing, navigates Pagefind results, and bridges to Ask Piyush', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'desktop command palette keyboard navigation');
    await page.route('**/pagefind/pagefind-ui.css', (route) =>
      route.fulfill({ contentType: 'text/css', body: '' }),
    );
    await page.route('**/pagefind/pagefind-ui.js', (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `window.PagefindUI = class {
          constructor(opts) {
            const mount = document.querySelector(opts.element);
            const input = document.createElement('input');
            input.className = 'pagefind-ui__search-input';
            const results = document.createElement('div');
            input.addEventListener('input', () => {
              const q = input.value.trim();
              results.replaceChildren();
              if (!q) return;
              const link = document.createElement('a');
              link.className = 'pagefind-ui__result-link';
              link.href = '/blog/rag-vs-long-context';
              link.textContent = 'RAG vs Long Context';
              results.appendChild(link);
            });
            mount.append(input, results);
          }
        };`,
      }),
    );

    await page.goto('/');
    await page.keyboard.press('/');
    const dialog = page.locator('#command-palette');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-search-quick]')).toBeVisible();

    const input = dialog.locator('#site-search-input');
    await input.fill('retrieval');

    await expect(dialog.locator('[data-search-quick]')).toBeHidden();
    const askRow = dialog.locator('[data-search-ask]');
    await expect(askRow).toBeVisible();
    await expect(askRow).toHaveAttribute('href', '/ask#q=retrieval');

    // ArrowDown focuses the live Pagefind result first, then the Ask Piyush bridge
    await page.keyboard.press('ArrowDown');
    const firstResult = dialog.locator('.pagefind-ui__result-link').first();
    await expect(firstResult).toBeFocused();
    await expect(firstResult).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowDown');
    await expect(askRow).toBeFocused();
    await expect(askRow).toHaveAttribute('aria-selected', 'true');
  });

  test('article pages render build-time code/anchor chrome without JS and use compact footer', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/blog/building-mcp-server-typescript/');

    const firstCodeBlock = page.locator('.blog-post-content .code-block').first();
    await expect(firstCodeBlock).toBeVisible();
    await expect(firstCodeBlock.locator('.code-block__lang')).not.toBeEmpty();
    await expect(firstCodeBlock.locator('.code-block__copy')).toBeVisible();

    const firstAnchor = page.locator('.blog-post-content h2[id] .heading-anchor').first();
    await expect(firstAnchor).toHaveAttribute('href', /^#.+/);
    expect(await firstAnchor.textContent()).toBe('');

    await expect(page.locator('footer.site-footer--compact')).toBeVisible();
    await expect(page.locator('footer.site-footer--compact h2')).toHaveCount(0);
    await context.close();
  });

  test('bookmarking a post surfaces the Saved filter chip on /blog', async ({ page }) => {
    await page.route('**/api/reactions*', async (route) => {
      const req = route.request();
      if (req.method() === 'POST') {
        await route.fulfill({ json: { count: 1 } });
        return;
      }
      await route.fulfill({ json: { like: 0, helpful: 0, insightful: 0, bookmark: 0 } });
    });

    await page.goto('/blog/rag-vs-long-context/', { waitUntil: 'networkidle' });
    const bookmarkBtn = page.locator('.post-reactions button[data-reaction="bookmark"]');
    await bookmarkBtn.click();
    await expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'true');

    await page.goto('/blog/', { waitUntil: 'networkidle' });
    const savedChip = page.locator('[data-filter-saved]');
    await expect(savedChip).toBeVisible();
    await expect(savedChip).toContainText('1');
    await savedChip.click();
    await expect(savedChip).toHaveAttribute('aria-pressed', 'true');
    const visibleCards = page.locator('[data-post-card]:not([hidden])');
    await expect(visibleCards).toHaveCount(1);
    await expect(visibleCards.first()).toHaveAttribute('data-slug', 'rag-vs-long-context');
  });

  test('blog empty state forwards query to /search?q=... and /search hydrates it', async ({ page }) => {
    await page.goto('/blog/');
    await page.locator('#blog-search').fill('zzzz-nonexistent-term');
    const fulltext = page.locator('[data-fulltext-search]');
    await expect(fulltext).toBeVisible();
    await expect(fulltext).toHaveAttribute('href', '/search?q=zzzz-nonexistent-term');

    await page.goto('/search?q=astro');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the thing you half-remember.');
  });

  test('article reading UX: code-block bar + copy, heading anchors, relative breadcrumbs, and closing-rail alignment', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'desktop alignment and hover checks');
    await page.setViewportSize({ width: 1280, height: 900 });

    // Pick a post with code blocks and headings
    await page.goto('/blog/building-mcp-server-typescript/');
    await page.waitForLoadState('networkidle');

    // Code block bar + language label + Copy button
    const firstCodeBlock = page.locator('.blog-post-content .code-block').first();
    await expect(firstCodeBlock).toBeVisible();
    await expect(firstCodeBlock.locator('.code-block__lang')).not.toBeEmpty();
    const copyBtn = firstCodeBlock.locator('.code-block__copy');
    await expect(copyBtn).toBeVisible();

    // Heading anchors exist and preserve heading textContent
    const firstAnchor = page.locator('.blog-post-content h2[id] .heading-anchor').first();
    await expect(firstAnchor).toHaveAttribute('href', /^#.+/);
    expect(await firstAnchor.textContent()).toBe('');

    // Breadcrumbs use relative hrefs (no https://piyushmehta.com)
    const crumbHref = await page.locator('.blog-post-breadcrumbs a').first().getAttribute('href');
    expect(crumbHref).toBe('/');

    // Closing-rail alignment parity: .article-feedback and .subscribe align with .blog-post-content
    const [proseBox, feedbackBox, subscribeBox] = await Promise.all([
      page.locator('.blog-post-content').boundingBox(),
      page.locator('.article-feedback').boundingBox(),
      page.locator('.subscribe').boundingBox(),
    ]);
    expect(Math.abs(proseBox!.x - feedbackBox!.x)).toBeLessThanOrEqual(40);
    expect(Math.abs(proseBox!.x - subscribeBox!.x)).toBeLessThanOrEqual(40);

    // Dual-theme Shiki contrast in light theme passes axe without serious/critical violations
    const themeToggle = page.locator('#theme-toggle-btn');
    if (/Switch to light theme/i.test((await themeToggle.getAttribute('aria-label')) ?? '')) {
      await themeToggle.click();
    }
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad, bad.map((v) => `${v.id}: ${v.description}`).join('\n')).toHaveLength(0);
  });

  test('article mobile TOC auto-closes on selection and Ask about this post opens PostAskPanel', async ({ page }) => {
    await page.route('**/api/chat/config', (route) => route.fulfill({ json: { siteKey: 'test-key' } }));
    await page.route('**/api/chat/session', (route) => route.fulfill({ json: { session: 'sess' } }));
    await page.route('**/api/chat/post', (route) =>
      route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: 'data: {"type":"text-start","id":"t"}\n\ndata: {"type":"text-delta","id":"t","delta":"Summary."}\n\ndata: {"type":"text-end","id":"t"}\n\ndata: [DONE]\n\n',
      }),
    );

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/blog/rag-vs-long-context/');
    await expect(page.locator('[data-post-ask][data-initialized="true"]')).toBeAttached();

    const disclosure = page.locator('details[data-article-toc="mobile"]');
    await disclosure.locator('summary').click();
    await expect(disclosure).toHaveAttribute('open', '');
    await disclosure.locator('a').first().click();
    await expect(disclosure).not.toHaveAttribute('open', '');

    // Clicking "Ask about this post" opens PostAskPanel in-place
    await page.locator('[data-open-post-ask] a').click();
    await expect(page.locator('[data-post-ask-panel]')).toBeVisible();
  });

  test('Ask Piyush uses single document scroll and exposes mobile evidence disclosure', async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `window.turnstile={render:(el,o)=>{window.__tsCb=o.callback;return 'w1'},execute:()=>setTimeout(()=>window.__tsCb('tok'),0),remove(){},reset(){}}`,
      }),
    );
    await page.route('**/api/chat/session', (route) =>
      route.fulfill({ json: route.request().method() === 'GET' ? { siteKey: 'test-key' } : { session: 'sess' } }),
    );
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body:
          'data: {"type":"text-start","id":"t"}\n\n' +
          'data: {"type":"text-delta","id":"t","delta":"Piyush built FocusTube."}\n\n' +
          'data: {"type":"text-end","id":"t"}\n\n' +
          'data: {"type":"data-trace","id":"trace","data":{"scope":"classifier","verdict":"answered","sources":1,"provider":"workers-ai","guard":"passed"}}\n\n' +
          'data: {"type":"source-url","sourceId":"s0","url":"https://piyushmehta.com/projects/focustube","title":"FocusTube"}\n\n' +
          'data: [DONE]\n\n',
      }),
    );

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/ask');
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();

    // No nested scroll container on .ask__log
    const overflowY = await page.locator('.ask__log').evaluate((el) => getComputedStyle(el).overflowY);
    expect(overflowY).toBe('visible');

    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    const mobileEvidence = page.locator('.ask__mobile-evidence').first();
    await expect(mobileEvidence).toBeVisible();
    await mobileEvidence.locator('summary').click();
    await expect(mobileEvidence.locator('.ask-steps li')).toHaveCount(4);
  });

  test('homepage compact footer, mobile nav wordmark, tablet nav wordmark, and self-hosted mono font', async ({
    page,
    request,
    isMobile,
  }) => {
    const fontRes = await request.get('/fonts/source-code-pro-latin-var.woff2');
    expect(fontRes.status()).toBe(200);

    await page.goto('/');
    // Compact homepage footer omits the redundant display heading
    await expect(page.locator('footer.site-footer--compact h2')).toHaveCount(0);
    await expect(page.locator('footer.site-footer--compact nav a[href="/search"]')).toBeVisible();

    if (!isMobile) {
      await page.setViewportSize({ width: 800, height: 900 });
      await expect(page.locator('.site-nav__brand strong')).toBeVisible();
      await expect(page.locator('.site-nav__links a[href="/contact-me"]')).toBeVisible();
    } else {
      await expect(page.locator('.site-nav__edition')).toHaveCount(0);
      await expect(page.locator('.site-nav__brand strong')).toBeVisible();
    }
  });

  for (const route of ['/resume', '/services', '/uses', '/react-developer', '/about', '/search']) {
    test(`${route} passes axe in both themes`, async ({ page }) => {
      for (const theme of ['professional-dark', 'professional-light']) {
        await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
        await page.goto(route, { waitUntil: 'networkidle' });
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(bad, `${route} (${theme}): ${bad.map((v) => v.id).join(', ')}`).toHaveLength(0);
      }
    });
  }
});
