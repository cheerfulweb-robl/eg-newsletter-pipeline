import { test, expect } from '@playwright/test';
import { detectOverflow } from '../helpers/overflow';
import { setupSupabaseMocks } from '../helpers/supabaseMock';

test.describe('Admin Interactive States (Mobile 390x844)', () => {
  test.beforeEach(async ({ page }) => {
    await setupSupabaseMocks(page, { authenticated: true });
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('@smoke admin-approvals tabs and Beginners Guide do not overflow', async ({ page }) => {
    await page.goto('/staff/admin-approvals.html?view=events', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);

    const initialOverflow = await detectOverflow(page);
    expect(
      initialOverflow.overflowPixels,
      `Initial admin-approvals overflow: ${JSON.stringify(initialOverflow.offenders.slice(0, 5), null, 2)}`
    ).toBeLessThanOrEqual(1);

    // Toggle Beginner's Guide if present
    const guideSummary = page.locator('.wg-admin-guide summary').first();
    if (await guideSummary.count()) {
      await guideSummary.click();
      await page.waitForTimeout(200);
      const guideOpenOverflow = await detectOverflow(page);
      expect(guideOpenOverflow.overflowPixels).toBeLessThanOrEqual(1);
    }

    // Switch through approval view tabs if present
    const tabButtons = page.locator('.view-tab-btn, [data-view-tab]');
    const count = await tabButtons.count();
    for (let i = 0; i < Math.min(count, 5); i++) {
      const tab = tabButtons.nth(i);
      if (await tab.isVisible()) {
        await tab.click();
        await page.waitForTimeout(200);
        const tabOverflow = await detectOverflow(page);
        expect(
          tabOverflow.overflowPixels,
          `Tab ${i} overflow: ${JSON.stringify(tabOverflow.offenders.slice(0, 5), null, 2)}`
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  test('@smoke admin-events, businesses, and snap-read have no overflow at 390x844', async ({ page }) => {
    for (const url of [
      '/staff/admin-events.html',
      '/staff/businesses.html',
      '/staff/snap-read.html',
      '/staff/maps.html',
    ]) {
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const res = await detectOverflow(page);
      expect(
        res.overflowPixels,
        `${url} overflowed by ${res.overflowPixels}px: ${JSON.stringify(res.offenders.slice(0, 5), null, 2)}`
      ).toBeLessThanOrEqual(1);
    }
  });
});
