import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const responsiveViewports = [
  { name: 'small mobile', width: 320, height: 800 },
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
] as const;

const PROJECTS = [
  ['Cadence', '/projects/cadence'],
  ['agentgate', '/projects/agentgate'],
  ['Understory', '/projects/understory'],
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
      'Piyush Mehta',
    );
    await expect(page.getByRole('link', { name: 'Explore work' })).toHaveAttribute('href', '#work');
    await expect(page.getByRole('link', { name: 'Send a message' })).toHaveAttribute(
      'href',
      '/contact-me',
    );

    await expect(writing(page).getByRole('link', { name: 'All articles' })).toHaveAttribute('href', '/blog');
    await expect(page.getByRole('link', { name: 'Résumé', exact: true })).toHaveAttribute('href', '/resume');
    const selectors = work(page).getByRole('group', { name: 'Select a project' });
    await expect(selectors.getByRole('button')).toHaveText(PROJECTS.map(([title]) => title));
    for (const [title, href] of PROJECTS) {
      const choice = selectors.getByRole('button', { name: title, exact: true });
      await choice.click();
      await expect(choice).toHaveAttribute('aria-pressed', 'true');
      await expect(work(page).getByRole('heading', { level: 3 })).toHaveCount(1);
      await expect(work(page).getByRole('link', { name: 'Case study' })).toHaveAttribute('href', href);
      await work(page).getByRole('button', { name: 'Flip cartridge' }).click();
      await expect(page.locator('#tradeoff')).toContainText(title);
      await expect(page.locator('#turn')).toHaveAttribute('aria-pressed', 'true');
    }
    await selectors.getByRole('button', { name: 'agentgate' }).click();
    await expect(work(page).getByRole('link', { name: 'Simulator' })).toHaveAttribute(
      'href',
      '/lab/agent-gate',
    );
    await expect(writing(page).getByRole('listitem')).toHaveCount(5);
  });

  test('can explore the three samples without WebGL', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = new Proxy(original, {
        apply(target, canvas, args) {
          return args[0] === 'webgl2' ? null : Reflect.apply(target, canvas, args);
        },
      });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Sessions', exact: true }).click();
    await expect(page.locator('#quote')).toContainText('Redis Cluster');
    await page.getByRole('button', { name: 'agentgate' }).click();
    await expect(page.locator('#agentgate .result')).toContainText('Blocked');
    await page.getByRole('button', { name: 'Run test' }).click();
    await expect(page.locator('#agentgate .result')).toContainText('Passed');
    await page.getByRole('button', { name: 'Focus test' }).click();
    await expect(page.locator('#agentgate .result')).toContainText('Blocked');
    await page.getByRole('button', { name: 'Understory' }).click();
    await page.getByRole('button', { name: 'Missing source' }).click();
    await expect(page.locator('#understory .result')).toContainText('no matching source');
    await page.getByRole('button', { name: 'Flip cartridge' }).click();
    await expect(page.locator('#fallback span')).toBeVisible();
    await expect(page.locator('#fallback span')).toContainText('Understory');
  });

  test('restores the rooftop and its controls on return with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('#scene')).toHaveAttribute('data-drawn', 'true');
    await expect(page.getByRole('button', {name: 'Resume motion'})).toHaveCount(2);
    await page.locator('#time').click();
    await expect(page.locator('#time')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#cat').click();
    await expect(page.locator('#greeting')).toHaveText('Purr…');
    const print = page.locator('.portrait .print');
    const mask = () => print.evaluate((image) => getComputedStyle(image).clipPath);
    await expect(print).toBeVisible();
    expect(await print.boundingBox()).toEqual(await portrait(page).boundingBox());
    const pixelArt = await mask();
    await page.getByRole('button', { name: 'See original' }).click();
    await expect(page.locator('.portrait button')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(mask).toContain('100%');
    await page.getByRole('link', { name: 'More about me' }).click();
    await expect(page).toHaveURL(/about\/?$/);
    await expect(page.getByRole('button', { name: 'Pixel art' })).toBeVisible();
    expect(await print.boundingBox()).toEqual(await portrait(page).boundingBox());
    await expect.poll(mask).toContain('100%');
    await page.getByRole('button', { name: 'Pixel art' }).click();
    await expect.poll(mask).toBe(pixelArt);
    await page.locator('.site-nav__brand').click();
    await expect(page.locator('#scene')).toHaveAttribute('data-drawn', 'true');
    await expect(page.locator('#time')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#roof .pause').click();
    await expect(page.getByRole('button', {name: 'Pause motion'})).toHaveCount(2);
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

      // Reading order: rooftop, work, writing, speaker portrait.
      const tops = [];
      for (const section of [page.locator('#home-title'), work(page), writing(page), portrait(page)]) {
        tops.push((await section.boundingBox())!.y);
      }
      expect(tops).toEqual([...tops].sort((a, b) => a - b));

      const primary = await page.getByRole('link', { name: 'Explore work' }).boundingBox();
      expect((primary?.y ?? Infinity) + (primary?.height ?? 0)).toBeLessThanOrEqual(viewport.height);

      for (const name of ['Explore work', 'Résumé', 'Send a message']) {
        const box = await page.getByRole('link', { name }).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    });
  }

  test('keeps the hero accessible and actionable', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const primaryAction = page.getByRole('link', { name: 'Explore work' });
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
    test(`keeps hero headline clear of the illustrated engineer at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/', { waitUntil: 'networkidle' });

      const [h1Box, sceneBox, catBox] = await Promise.all([
        page.locator('#home-title').boundingBox(),
        page.locator('#scene').boundingBox(),
        page.getByRole('button', { name: 'Pet the rooftop cat' }).boundingBox(),
      ]);

      expect(h1Box).not.toBeNull();
      expect(sceneBox).not.toBeNull();
      expect(catBox).not.toBeNull();
      // The laptop is 156 artwork pixels left of the cat area, which is 52 pixels wide.
      const laptop = catBox!.x - catBox!.width * 3;
      expect(h1Box!.x + h1Box!.width).toBeLessThanOrEqual(laptop);
      expect(catBox!.x + catBox!.width).toBeLessThanOrEqual(sceneBox!.width);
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
