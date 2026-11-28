import { test, expect } from '@playwright/test';
import { setupSupabaseMocks } from '../helpers/supabaseMock';

const VISUAL_TARGETS = [
  { name: 'home', path: '/', auth: false },
  { name: 'events', path: '/events', auth: false },
  { name: 'staff-login', path: '/staff/login.html', auth: false },
  { name: 'admin-approvals', path: '/staff/admin-approvals.html', auth: true },
];

const VISUAL_VIEWPORTS: [string, number, number][] = [
  ['mobile', 390, 844],
  ['tablet', 768, 1024],
  ['desktop', 1440, 900],
];

test.describe('Visual Regression Baselines', () => {
  for (const target of VISUAL_TARGETS) {
    for (const [label, width, height] of VISUAL_VIEWPORTS) {
      test(`${target.name} ${label} (${width}x${height})`, async ({ page }) => {
        await setupSupabaseMocks(page, { authenticated: target.auth });
        await page.setViewportSize({ width, height });
        await page.goto(target.path, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);

        await expect(page).toHaveScreenshot(`${target.name}-${label}.png`, {
          animations: 'disabled',
          maxDiffPixelRatio: 0.01,
        });
      });
    }
  }
});
