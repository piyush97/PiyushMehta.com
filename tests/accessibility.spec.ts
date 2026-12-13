import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
  { path: '/', name: 'home' },
  { path: '/blog', name: 'blog' },
  { path: '/projects', name: 'projects' },
  { path: '/resume', name: 'resume' },
  { path: '/404', name: '404' },
  { path: '/privacy-policy', name: 'privacy policy' },
  { path: '/terms-of-service', name: 'terms of service' },
  // Task-list checkboxes and legacy demo islands
  { path: '/blog/zero-downtime-database-migration-at-scale', name: 'migration post' },
];

for (const { path, name } of PAGES) {
  test(`${name} has no critical a11y violations`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .exclude('[data-axe-ignore]')
      .analyze();

    expect(
      results.violations.filter((v) => v.impact === 'critical'),
      `Critical a11y violations on ${path}:\n${results.violations
        .filter((v) => v.impact === 'critical')
        .map((v) => `  [${v.id}] ${v.description}`)
        .join('\n')}`
    ).toHaveLength(0);
  });
}

test('blog post has no critical a11y violations', async ({ page }) => {
  await page.goto('/blog');
  await page.waitForLoadState('networkidle');

  const firstPost = page.locator('[data-post-card] a').first();
  const href = await firstPost.getAttribute('href');
  if (!href) return;

  await page.goto(href);
  await page.waitForLoadState('networkidle');

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  expect(
    results.violations.filter((v) => v.impact === 'critical'),
    `Critical a11y violations on blog post:\n${results.violations
      .filter((v) => v.impact === 'critical')
      .map((v) => `  [${v.id}] ${v.description}`)
      .join('\n')}`
  ).toHaveLength(0);
});

// Regression guards for the 2026-12-08 audit P1 batch + light-mode explainer migration.
const AUDITED = [
  '/blog/zero-downtime-database-migration-at-scale',
  '/blog/bloom-filters',
  '/blog/python-pth-startup-hook',
  '/blog/agent-distraction-dead-todo-tax',
  '/blog/cve-2026-119618-mod-http2-race',
  '/blog/openssh-musl-asterisk-bypass',
  '/blog/tech-layoffs-economy-analysis',
  '/privacy-policy',
  '/terms-of-service',
];
for (const path of AUDITED) {
  for (const theme of ['professional-dark', 'professional-light']) {
    test(`${path} (${theme}) has no serious or critical a11y violations`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      // Hydrate lazy demo islands before scanning.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 50));
        }
      });
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .exclude('iframe')
        .exclude('[data-axe-ignore]')
        .analyze();
      const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(bad, bad.map((v) => `  [${v.id}] ${v.nodes.length}× ${v.description}`).join('\n')).toHaveLength(0);
    });
  }
}

test('risk detail is a native modal dialog: named, focus moves in, Escape closes and returns focus', async ({ page }) => {
  await page.goto('/blog/zero-downtime-database-migration-at-scale');
  const card = page.getByRole('button', { name: /Replication Lag Spike/ });
  await card.scrollIntoViewIfNeeded();
  // client:visible island: wait for hydration before clicking.
  await expect(page.locator('astro-island', { has: card })).not.toHaveAttribute('ssr', /.*/);
  await card.click();
  const dialog = page.getByRole('dialog', { name: 'Replication Lag Spike' });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => (d as HTMLDialogElement).matches(':modal'))).toBe(true);
  await expect(page.locator('dialog :focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(card).toBeFocused();
  await card.click();
  await page.getByRole('button', { name: 'Close risk details' }).click();
  await expect(dialog).toBeHidden();
});

test('architecture component detail is a native modal with a named close button', async ({ page }) => {
  await page.goto('/blog/zero-downtime-database-migration-at-scale');
  const svgButton = page.locator('foreignObject button').first();
  await svgButton.scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island', { has: svgButton })).not.toHaveAttribute('ssr', /.*/);
  await svgButton.click();
  const dialog = page.locator('dialog:modal');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/.+/);
  await page.getByRole('button', { name: 'Close component details' }).click();
  await expect(page.locator('dialog:modal')).toHaveCount(0);
  await expect(svgButton).toBeFocused();
});

for (const theme of ['professional-dark', 'professional-light']) {
  for (const path of ['/videos', '/contact-me', '/lab/bloom-filter', '/404']) {
    test(`${path} (${theme}) has no serious or critical a11y violations`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .exclude('iframe')
        .exclude('[data-axe-ignore]')
        .analyze();
      const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(bad, bad.map((v) => `  [${v.id}] ${v.nodes.length}× ${v.description}`).join('\n')).toHaveLength(0);
    });
  }
}

test('theme toggle names the theme it switches to', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'professional-dark'));
  await page.goto('/');
  // Phones reach the theme control through the menu.
  if (isMobile) await page.getByRole('button', { name: 'Toggle menu' }).click();
  const toggle = page.locator(isMobile ? '#mobile-theme-toggle-btn' : '#theme-toggle-btn');
  await expect(toggle).toHaveAccessibleName('Switch to light theme');
  await expect(toggle).not.toHaveAttribute('aria-pressed', /.*/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Switch to dark theme');
});

test('lab demo outline goes h1 → h2 before any h3', async ({ page }) => {
  await page.goto('/lab/bloom-filter');
  const levels = await page.locator('main :is(h1, h2, h3, h4)').evaluateAll((hs) =>
    hs.map((h) => Number(h.tagName[1]))
  );
  for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
});
