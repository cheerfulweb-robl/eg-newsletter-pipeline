import { describe, it, expect } from 'vitest';
import {
  isImageExpired,
  resolveBusinessImage,
  resolveListingImage,
  getActiveSpecialNotice,
  SITE_DEFAULT_IMAGE,
} from '../src/utils/listingImage.js';

describe('listingImage expiry & custom default fallback', () => {
  const today = '2026-12-01';

  it('detects expired vs active image dates', () => {
    expect(isImageExpired('2026-11-30', today)).toBe(true);
    expect(isImageExpired('2026-12-01', today)).toBe(false);
    expect(isImageExpired('2026-12-25', today)).toBe(false);
    expect(isImageExpired(null, today)).toBe(false);
    expect(isImageExpired('', today)).toBe(false);
  });

  it('shows active scan image while unexpired, then reverts to business Custom Default Image, then site fallback', () => {
    const biz = {
      image_url: 'https://example.ca/christmas-promo.webp',
      image_expires_at: '2026-12-24',
      default_image_url: 'https://example.ca/storefront-default.webp',
    };
    expect(resolveBusinessImage(biz, SITE_DEFAULT_IMAGE, '2026-12-01')).toBe('https://example.ca/christmas-promo.webp');
    expect(resolveBusinessImage(biz, SITE_DEFAULT_IMAGE, '2026-12-24')).toBe('https://example.ca/christmas-promo.webp');
    expect(resolveBusinessImage(biz, SITE_DEFAULT_IMAGE, '2026-12-25')).toBe('https://example.ca/storefront-default.webp');

    const bizNoCustom = {
      image_url: 'https://example.ca/christmas-promo.webp',
      image_expires_at: '2026-11-30',
      default_image_url: null,
    };
    expect(resolveBusinessImage(bizNoCustom, SITE_DEFAULT_IMAGE, '2026-12-01')).toBe(SITE_DEFAULT_IMAGE);
  });

  it('resolves listing scan image -> business custom default -> site fallback on expiry', () => {
    const biz = {
      image_url: 'https://example.ca/expired-biz-promo.webp',
      image_expires_at: '2026-11-20',
      default_image_url: 'https://example.ca/bistro-default.webp',
    };
    const listing = {
      image_url: 'https://example.ca/flyer.webp',
      image_expires_at: '2026-12-10',
    };
    expect(resolveListingImage(listing, biz, SITE_DEFAULT_IMAGE, { todayYmd: '2026-12-01' })).toBe('https://example.ca/flyer.webp');
    expect(resolveListingImage(listing, biz, SITE_DEFAULT_IMAGE, { todayYmd: '2026-12-11' })).toBe('https://example.ca/bistro-default.webp');
    expect(resolveListingImage(listing, null, SITE_DEFAULT_IMAGE, { todayYmd: '2026-12-11' })).toBe(SITE_DEFAULT_IMAGE);
  });

  it('returns active special notice through expiry date and hides it once expired', () => {
    const biz = {
      special_notice: 'Christmas Eve Hours: Open 8 AM - 2 PM',
      special_notice_expires_at: '2026-12-24',
    };
    expect(getActiveSpecialNotice(biz, '2026-12-01')).toBe('Christmas Eve Hours: Open 8 AM - 2 PM');
    expect(getActiveSpecialNotice(biz, '2026-12-24')).toBe('Christmas Eve Hours: Open 8 AM - 2 PM');
    expect(getActiveSpecialNotice(biz, '2026-12-25')).toBeNull();
    expect(getActiveSpecialNotice({ special_notice: 'Open Daily 9-5' }, '2026-12-25')).toBe('Open Daily 9-5');
  });
});
