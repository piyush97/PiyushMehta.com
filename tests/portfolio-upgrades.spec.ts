import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('portfolio high-leverage upgrades', () => {
  test('hero proof switcher works via keyboard and homepage embeds live AgentGate simulator', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const evidence = page.locator('[data-home-section="evidence"]');
    const firstTab = evidence.getByRole('tab', { name: /01 Understory/ });
    await firstTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(evidence.getByRole('tab', { name: /02 agentgate/ })).toBeFocused();
    await expect(evidence.getByRole('heading', { name: 'agentgate' })).toBeVisible();

    await page.keyboard.press('End');
    await expect(evidence.getByRole('tab', { name: /03 Enterprise AI/ })).toBeFocused();
    await expect(evidence.getByRole('heading', { name: 'Enterprise AI Workflows' })).toBeVisible();

    const sandbox = page.locator('[data-home-lab-sandbox]');
    await expect(sandbox).toBeVisible();
    await sandbox.getByRole('button', { name: 'Weakened auth test' }).click();
    await expect(sandbox.locator('[data-verdict]')).toContainText('Blocked by Test integrity');

    const integrityCheckbox = sandbox.locator('[data-check="integrity"] input[type="checkbox"]');
    await integrityCheckbox.uncheck();
    await expect(sandbox.locator('[data-verdict]')).toContainText('Merged with a vulnerability');
  });

  test('/lab filters simulators by topic and renders schematic previews', async ({ page }) => {
    await page.goto('/lab', { waitUntil: 'networkidle' });

    await expect(page.locator('[data-lab-item] .lab-schematic')).toHaveCount(8);
    await page.getByRole('button', { name: 'Security' }).click();
    await expect(page.locator('[data-lab-count]')).toHaveText('3');
    await expect(page.locator('[data-lab-item="cache-channel"]')).toBeVisible();
    await expect(page.locator('[data-lab-item="bloom-filter"]')).toBeHidden();

    await page.getByRole('button', { name: 'All' }).click();
    await expect(page.locator('[data-lab-count]')).toHaveText('8');
  });

  test('/projects filters by category while keeping proof badges inside single row links', async ({
    page,
  }) => {
    await page.goto('/projects', { waitUntil: 'networkidle' });

    const index = page.locator('[data-work-section="index"]');
    await expect(index.locator('a')).toHaveCount(12);
    await expect(index.locator('.case-index__badge').first()).toBeVisible();

    await page.getByRole('button', { name: 'Enterprise' }).click();
    await expect(page.locator('[data-case-count]')).toHaveText('3');
    await page.getByRole('button', { name: 'All' }).click();
    await expect(page.locator('[data-case-count]')).toHaveText('12');
  });

  test('case study dossiers render interactive diagrams, simulators, and backfilled sections', async ({
    page,
  }) => {
    await page.goto('/projects/agentgate', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-case-diagram]')).toBeVisible();
    await page.locator('[data-case-diagram]').getByRole('tab', { name: /5 Pure Rules/ }).click();
    await expect(page.locator('[data-case-diagram]')).toContainText(
      'Detects test-weakened, guardrail-edited',
    );
    await expect(page.locator('[data-gate-sim]')).toBeVisible();

    await page.goto('/projects/roasttube', { waitUntil: 'networkidle' });
    await expect(page.locator('.pipe')).toBeVisible();

    for (const slug of ['indian-food-recommends', 'focustube']) {
      await page.goto(`/projects/${slug}`, { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading', { name: 'Architecture' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Tradeoffs' })).toBeVisible();
    }
  });

  test('/about renders speaking showcase with loaded talk assets', async ({ page }) => {
    await page.goto('/about', { waitUntil: 'networkidle' });
    const speaking = page.locator('[data-about-section="speaking"]');
    await expect(speaking).toBeVisible();
    const images = speaking.locator('.speaking-card img');
    await expect(images).toHaveCount(4);
    for (const img of await images.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    }
  });

  test('footer system ledger dialog and /colophon work and pass axe in both themes', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    const trigger = page.locator('[data-system-ledger-open]');
    await trigger.click();

    const dialog = page.locator('#system-ledger-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-ledger-colo]')).not.toHaveText('Inspecting…');
    await expect(dialog.locator('[data-ledger-js]')).toContainText('KB');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    for (const theme of ['professional-dark', 'professional-light']) {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      for (const route of ['/colophon', '/projects/agentgate', '/lab']) {
        await page.goto(route, { waitUntil: 'networkidle' });
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .exclude('[data-axe-ignore]')
          .analyze();
        const bad = results.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(bad, `${route} (${theme}): ${bad.map((v) => v.id).join(', ')}`).toHaveLength(0);
      }
    }
  });
});
