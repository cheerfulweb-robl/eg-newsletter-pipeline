import { test, expect } from '@playwright/test';
import { detectOverflow } from '../helpers/overflow';
import { setupSupabaseMocks } from '../helpers/supabaseMock';

test.describe('Navigation & Mobile Drawer States', () => {
  test('@smoke public mobile navbar drawer opens and closes without overflow', async ({ page }) => {
    await setupSupabaseMocks(page, { authenticated: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);

    const toggle = page.locator('button[aria-label*="menu" i], button[aria-label*="Menu" i]').first();
    if (await toggle.isVisible()) {
      await toggle.click();
      await page.waitForTimeout(250);
      const openOverflow = await detectOverflow(page);
      expect(openOverflow.overflowPixels).toBeLessThanOrEqual(1);

      const closeBtn = page.locator('button[aria-label*="close" i], button[aria-label*="Close" i]').first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
        await page.waitForTimeout(200);
      }
    }

    const closedOverflow = await detectOverflow(page);
    expect(closedOverflow.overflowPixels).toBeLessThanOrEqual(1);
  });

  test('@smoke staff login mobile drawer opens and closes without overflow', async ({ page }) => {
    await setupSupabaseMocks(page, { authenticated: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/staff/login.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);

    const toggle = page.locator('#btn-login-mobile-nav, .mobile-nav-toggle-btn').first();
    await expect(toggle).toBeVisible();
    await toggle.click();
    await page.waitForTimeout(250);

    const openOverflow = await detectOverflow(page);
    expect(openOverflow.overflowPixels).toBeLessThanOrEqual(1);

    const closeBtn = page.locator('.drawer-close-btn').first();
    if (await closeBtn.isVisible()) {
      await closeBtn.click();
      await page.waitForTimeout(200);
    }

    const closedOverflow = await detectOverflow(page);
    expect(closedOverflow.overflowPixels).toBeLessThanOrEqual(1);
  });
});
