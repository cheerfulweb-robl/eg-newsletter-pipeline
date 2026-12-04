import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteSrcRoot = path.resolve(__dirname, '..');

function normalizedSha256(relPath) {
  const raw = fs.readFileSync(path.join(siteSrcRoot, relPath), 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

// Update these hashes ONLY when the user explicitly requests changes to Header, Footer, or HeroGallery.
const LOCKED_HASHES = {
  'src/components/Navbar.jsx': '4d18ed8ef18a76b6ae5a5128ad29a67f4cf1783c59eae298eca9f39059851bc4',
  'src/components/Footer.jsx': 'b13c6b2cfecc6bb5b5b3d9c4e738dfc144d2c80f2bf5794869967579f3c891be',
  'src/components/HeroGallery.jsx': '81ed8f62d31d5bc34e5d63bbace947a898f5bdc12a055d8a94fa8d22a1313807',
};

describe('Header, Footer & HeroGallery Integrity Lock', () => {
  it('ensures no unrequested changes were made to Navbar.jsx, Footer.jsx, or HeroGallery.jsx', () => {
    for (const [rel, expectedHash] of Object.entries(LOCKED_HASHES)) {
      const actualHash = normalizedSha256(rel);
      expect(
        actualHash,
        `${rel} was modified! Header, Footer, and HeroGallery are LOCKED and require explicit user permission.`
      ).toBe(expectedHash);
    }
  });
});
