import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { setupSupabaseMocks } from '../helpers/supabaseMock';

const A11Y_ROUTES = [
  { path: '/', auth: false },
  { path: '/events', auth: false },
  { path: '/staff/login.html', auth: false },
  { path: '/staff/admin-approvals.html', auth: true },
];

test.describe('Accessibility & Locked Sizing Checks', () => {
  for (const item of A11Y_ROUTES) {
    test(`@smoke ${item.path} passes critical axe-core and >=16px input lock`, async ({ page }) => {
      await setupSupabaseMocks(page, { authenticated: item.auth });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(item.path, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();

      const critical = results.violations.filter((v) => v.impact === 'critical');
      expect(
        critical,
        `Critical accessibility violations on ${item.path}: ${JSON.stringify(critical, null, 2)}`
      ).toEqual([]);

      // Verify locked >= 16px font size on visible text inputs & selects
      const smallInputs = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea'))
          .filter((el) => {
            const s = getComputedStyle(el);
            return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length > 0;
          })
          .map((el) => ({
            tag: el.tagName,
            id: el.id,
            fontSize: parseFloat(getComputedStyle(el).fontSize),
          }))
          .filter((x) => x.fontSize < 16);
      });

      expect(smallInputs, `Inputs < 16px on ${item.path}: ${JSON.stringify(smallInputs)}`).toEqual([]);
    });
  }
});
