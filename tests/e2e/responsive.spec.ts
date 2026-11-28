import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectOverflow } from '../helpers/overflow';
import { setupSupabaseMocks } from '../helpers/supabaseMock';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const routes = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../fixtures/routes.json'), 'utf-8')
);

const ALL_VIEWPORTS: [number, number][] = [
  [320, 568],
  [360, 800],
  [375, 667],
  [390, 844],
  [393, 852],
  [414, 896],
  [430, 932],
  [568, 320],
  [844, 390],
  [932, 430],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
];

const SMOKE_VIEWPORTS: [number, number][] = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [1440, 900],
];

const isSmoke = process.env.PW_TIER === 'smoke';
const isAudit = process.env.PW_TIER === 'audit';
const activeViewports = (isSmoke || isAudit) ? SMOKE_VIEWPORTS : ALL_VIEWPORTS;
const publicRoutes = isSmoke
  ? routes.smoke.filter((r: any) => !r.requiresAuth)
  : [...routes.public, ...routes.staticPortals];
const staffRoutes = isSmoke
  ? routes.smoke.filter((r: any) => r.requiresAuth)
  : routes.staff;

test.describe('Public & Portal Pages — Responsive Overflow', () => {
  for (const route of publicRoutes) {
    for (const [width, height] of activeViewports) {
      test(`@smoke ${route.path} at ${width}x${height}`, async ({ page }, testInfo) => {
        await setupSupabaseMocks(page, { authenticated: false });
        await page.setViewportSize({ width, height });

        const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        expect(response?.ok()).toBeTruthy();

        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);

        const result = await detectOverflow(page);
        if (result.overflowPixels > 1) {
          await testInfo.attach('overflow-report', {
            body: JSON.stringify(result, null, 2),
            contentType: 'application/json',
          });
        }

        expect(
          result.overflowPixels,
          `${route.path} (${width}x${height}) overflowed by ${result.overflowPixels}px: ${JSON.stringify(
            result.offenders.slice(0, 5),
            null,
            2
          )}`
        ).toBeLessThanOrEqual(1);
      });
    }
  }
});

test.describe('Staff & Admin Pages — Responsive Overflow', () => {
  for (const route of staffRoutes) {
    for (const [width, height] of activeViewports) {
      test(`@smoke ${route.path} at ${width}x${height}`, async ({ page }, testInfo) => {
        await setupSupabaseMocks(page, { authenticated: Boolean(route.requiresAuth) });
        await page.setViewportSize({ width, height });

        const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        expect(response?.ok()).toBeTruthy();

        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);

        const result = await detectOverflow(page);
        if (result.overflowPixels > 1) {
          await testInfo.attach('overflow-report', {
            body: JSON.stringify(result, null, 2),
            contentType: 'application/json',
          });
        }

        expect(
          result.overflowPixels,
          `${route.path} (${width}x${height}) overflowed by ${result.overflowPixels}px: ${JSON.stringify(
            result.offenders.slice(0, 5),
            null,
            2
          )}`
        ).toBeLessThanOrEqual(1);
      });
    }
  }
});
