import { expect, test } from '@playwright/test';

test('renders habit tracker without errors and captures desktop and mobile screenshots', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect(page.getByRole('button', { name: /new habit/i })).toBeVisible();

  await page.screenshot({
    path: 'e2e/screenshots/desktop-home.png',
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(main).toBeVisible();

  await page.screenshot({
    path: 'e2e/screenshots/mobile-home.png',
    fullPage: true,
  });

  expect(consoleErrors, `Console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
  expect(pageErrors, `Page errors:\n${pageErrors.join('\n')}`).toEqual([]);
});
