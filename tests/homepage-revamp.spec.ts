import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const responsiveViewports = [
  { name: 'small mobile', width: 320, height: 800 },
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
] as const;

const PROJECTS = [
  ['Understory', '/projects/understory'],
  ['agentgate', '/projects/agentgate'],
  ['Enterprise AI Workflows', '/projects/enterprise-ai-workflows'],
] as const;

const portrait = (page: Page) =>
  page.getByRole('img', { name: 'Piyush Mehta speaking on stage at a developer conference' });
const work = (page: Page) => page.getByRole('region', { name: 'Selected work' });
const writing = (page: Page) => page.getByRole('region', { name: 'Recent writing' });
const themeButton = (page: Page) =>
  page.getByRole('button', { name: /^Switch to (light|dark) theme$/ });

test.describe('homepage', () => {
  test('renders the hero, selected work, and recent writing', async ({ page }) => {
    await page.setViewportSize({ width: 1672, height: 941 });
    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Building reliable web platforms and production AI tooling',
    );
    await expect(page.getByRole('link', { name: 'Read writing' })).toHaveAttribute('href', '/blog');
    await expect(page.getByRole('link', { name: 'Get in touch' })).toHaveAttribute(
      'href',
      '/contact-me',
    );

    await expect(work(page).getByRole('heading', { level: 3 })).toHaveText(
      PROJECTS.map(([title]) => title),
    );
    for (const [title, href] of PROJECTS) {
      await expect(work(page).getByRole('link', { name: title, exact: true })).toHaveAttribute(
        'href',
        href,
      );
    }
    await expect(work(page).getByRole('link', { name: 'Simulator' })).toHaveAttribute(
      'href',
      '/lab/agent-gate',
    );
    await expect(writing(page).getByRole('listitem')).toHaveCount(5);
  });

  for (const viewport of responsiveViewports) {
    test(`fits without overflow at ${viewport.name} width`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/', { waitUntil: 'networkidle' });

      await expect(
        page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', {
          name: 'Piyush Mehta (home)',
        }),
      ).toHaveAttribute('href', '/');

      const dimensions = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);

      // Reading order: introduction, portrait, work, writing.
      const tops = [];
      for (const section of [page.locator('#home-title'), portrait(page), work(page), writing(page)]) {
        tops.push((await section.boundingBox())!.y);
      }
      expect(tops).toEqual([...tops].sort((a, b) => a - b));

      const primary = await page.getByRole('link', { name: 'Read writing' }).boundingBox();
      expect((primary?.y ?? Infinity) + (primary?.height ?? 0)).toBeLessThanOrEqual(viewport.height);

      for (const name of ['Read writing', 'Get in touch']) {
        const box = await page.getByRole('link', { name }).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    });
  }

  test('keeps the hero accessible and actionable', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const primaryAction = page.getByRole('link', { name: 'Read writing' });
    await primaryAction.focus();
    expect(
      await primaryAction.evaluate((element) => getComputedStyle(element).outlineStyle),
    ).not.toBe('none');
    await expect(portrait(page)).toBeVisible();

    const background = () =>
      page.locator('.home').evaluate((element) => getComputedStyle(element).backgroundColor);
    const backgroundBefore = await background();
    // Phones reach the theme control through the menu.
    if (isMobile) await page.getByRole('button', { name: 'Toggle menu' }).click();
    await themeButton(page).click();
    await expect.poll(background).not.toBe(backgroundBefore);
  });

  for (const theme of ['light', 'dark']) {
    test(`has no serious accessibility violations in the ${theme} theme`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .exclude('[data-axe-ignore]')
        .analyze();
      const bad = results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
      expect(bad, bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`).join('\n')).toHaveLength(0);
    });
  }

  test('keeps theme access inside the mobile panel', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto('/', { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: 'Toggle menu' }).click();
    await expect(themeButton(page)).toBeVisible();
    await themeButton(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  for (const viewport of [
    { width: 1672, height: 941 },
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 800 },
  ]) {
    test(`keeps hero headline clear of portrait at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/', { waitUntil: 'networkidle' });

      const [h1Box, portraitBox] = await Promise.all([
        page.locator('#home-title').boundingBox(),
        portrait(page).boundingBox(),
      ]);

      expect(h1Box).not.toBeNull();
      expect(portraitBox).not.toBeNull();
      expect(h1Box!.x + h1Box!.width).toBeLessThanOrEqual(portraitBox!.x + 2);
    });
  }
});

// Most read is a server island backed by Redis and may render nothing, so measure the slot that
// owns its column: it exists either way, and the island fills it.
for (const width of [1440, 390]) {
  test(`most read on /blog shares the page column at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/blog', { waitUntil: 'networkidle' });
    const [a, b] = await Promise.all([
      page.locator('.writing-most-read').boundingBox(),
      page.locator('.writing-index').first().boundingBox(),
    ]);
    expect(a, '.writing-most-read not rendered').not.toBeNull();
    expect(Math.round(a!.x)).toBe(Math.round(b!.x));
    expect(Math.round(a!.width)).toBe(Math.round(b!.width));
    const island = page.locator('.writing-most-read .most-read');
    if (await island.count()) {
      const c = await island.boundingBox();
      expect(Math.round(c!.x)).toBe(Math.round(b!.x));
      expect(Math.round(c!.width)).toBe(Math.round(b!.width));
    }
  });
}
