import { expect, test } from '@playwright/test';

test('theme toggle maintains Dark Reader color scheme detection after client-side navigation', async ({ page, isMobile }) => {
  // Phones reach navigation and the theme control through the menu.
  const openMenu = async () => {
    if (isMobile) await page.getByRole('button', { name: 'Toggle menu' }).click();
  };
  await page.addInitScript(() => localStorage.setItem('theme', 'professional-dark'));
  await page.goto('/');
  await openMenu();
  const nav = isMobile ? page.locator('#mobile-panel') : page.getByLabel('Primary navigation');
  await nav.getByRole('link', { name: 'Work' }).click();
  await expect(page).toHaveURL(/\/projects\/?$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');

  await openMenu();
  await page.getByRole('button', { name: /^Switch to (light|dark) theme$/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});
