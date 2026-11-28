import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteSrcRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(siteSrcRoot, '..');

const LOCKED_COMPONENTS = [
  'src/pages/Home.jsx',
  'src/components/MobileBottomNav.jsx',
  'src/components/Navbar.jsx',
  'src/pages/EventsCalendar.jsx',
  'src/pages/ResidentDiscovery.jsx',
];

describe('Mobile text & touch target lock', () => {
  it('enforces locked >=16px minimum text and >=44px touch rules in site-src/src/index.css', () => {
    const css = fs.readFileSync(path.join(siteSrcRoot, 'src/index.css'), 'utf8');
    expect(css).toContain('MOBILE TEXT & TOUCH TARGETS LOCKED');
    expect(css).toContain('LOCKED MINIMUM FONT SIZE: 16px');
    expect(css).toContain('min-height: 44px');
    expect(css).toContain('font-size: max(16px, 1rem)');
  });

  it('enforces locked >=44px touch & 16px minimum text rules in website/staff/assets/styles.css', () => {
    const css = fs.readFileSync(path.join(repoRoot, 'website/staff/assets/styles.css'), 'utf8');
    expect(css).toContain('MOBILE TEXT & TOUCH TARGETS LOCKED');
    expect(css).toContain('LOCKED MINIMUM FONT SIZE: 16px');
    expect(css).toContain('min-height: 44px !important');
    expect(css).toContain('font-size: 16px !important');
    expect(css).toContain('font-size: max(16px, 1rem) !important');
    expect(css).toContain('.mobile-nav-toggle-btn');
    expect(css).toContain('.mobile-quick-approvals-badge');
    expect(css).toContain('.drawer-close-btn');
    expect(css).toContain('.site-account-popover a');
    expect(css).toContain('.footer-links li a');
    expect(css).toContain('.footer-bottom-row a');
  });

  it('contains zero sub-12px (9px/10px/11px) Tailwind classes in locked components', () => {
    for (const rel of LOCKED_COMPONENTS) {
      const src = fs.readFileSync(path.join(siteSrcRoot, rel), 'utf8');
      expect(src, `${rel} must not use text-[9px|10px|11px]`).not.toMatch(/text-\[(?:9|10|11)px\]/);
    }
  });

  it('keeps Home.jsx weekend carousel arrows at 44x44px (w-11 h-11) and MobileBottomNav at >=56px', () => {
    const home = fs.readFileSync(path.join(siteSrcRoot, 'src/pages/Home.jsx'), 'utf8');
    expect(home).toContain('w-11 h-11 items-center justify-center rounded-full');
    const nav = fs.readFileSync(path.join(siteSrcRoot, 'src/components/MobileBottomNav.jsx'), 'utf8');
    expect(nav).toContain('min-h-[56px]');
  });
});
