import { expect, test, type Page } from '@playwright/test';

const frame = (page: Page, plane: 'window' | 'desk') =>
  page.locator(`[data-${plane}]`).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

test('room controls work while paused and after a client-side visit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/blog');
  const art = page.locator('[data-room]');
  await expect(art).toHaveAttribute('data-paused', 'true');
  const rain = page.getByRole('button', { name: 'Rain', exact: true });
  const wet = await frame(page, 'window');
  await rain.click();
  await expect(rain).toHaveAttribute('aria-pressed', 'false');
  expect(await frame(page, 'window')).not.toEqual(wet);
  await page.getByRole('button', { name: 'Sunset' }).click();
  await expect(art).toHaveAttribute('data-time', 'dusk');
  await page.getByRole('navigation', { name: 'Footer navigation' }).getByRole('link', { name: 'Lab', exact: true }).click();
  await expect(art).toHaveAttribute('data-room', 'lab');
  await expect(art).toHaveAttribute('data-paused', 'true');
  const mint = await frame(page, 'desk');
  await page.getByRole('button', { name: 'Mix colours' }).click();
  expect(await frame(page, 'desk')).not.toEqual(mint);
  await page.getByRole('button', { name: 'Resume motion' }).click();
  const still = await frame(page, 'desk');
  await expect.poll(async () => (await frame(page, 'desk')) !== still).toBe(true);
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(art).toHaveAttribute('data-paused', 'true');
});

test('the arcade cabinets open their case studies without scripts', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto('/projects');
    for (const slug of ['cadence', 'agentgate', 'understory']) {
      const cabinet = page.locator(`.cabinet[href="/projects/${slug}"]`);
      await expect(cabinet).toBeVisible();
      await cabinet.click({ trial: true });
    }
    await page.getByRole('link', { name: 'Open Cadence case study' }).click();
    await expect(page.locator('[data-case-record]')).toHaveAttribute('data-case-slug', 'cadence');
  } finally {
    await page.close();
  }
});
