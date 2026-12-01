// Shared image resolution helper supporting temporary scan/promo image expiry
// and per-business Custom Default Image fallback before the site placeholder.

export const SITE_DEFAULT_IMAGE = '/placeholder-500x500.jpg';

export function getTorontoTodayYMD() {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function isImageExpired(expiresAt, todayYmd = getTorontoTodayYMD()) {
  const exp = String(expiresAt || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) return false;
  return exp < todayYmd;
}

export function cleanImageUrl(rawUrl, { allowPending = false } = {}) {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  if (!allowPending && s.startsWith('pending:')) return null;
  const cleaned = s.replace(/^pending:/, '').trim();
  return cleaned || null;
}

/**
 * Resolve the display image for a Business Directory row:
 * 1. Active image_url if present and NOT expired (image_expires_at >= today or null)
 * 2. Business's saved Custom Default Image (default_image_url)
 * 3. Site default fallback image (or null if siteFallback is null)
 */
export function resolveBusinessImage(
  business,
  siteFallback = SITE_DEFAULT_IMAGE,
  todayYmd = getTorontoTodayYMD()
) {
  if (!business) return siteFallback;
  const active = cleanImageUrl(business.image_url, { allowPending: true });
  if (active && !isImageExpired(business.image_expires_at, todayYmd)) {
    return active;
  }
  const customDefault = cleanImageUrl(business.default_image_url, { allowPending: true });
  if (customDefault) return customDefault;
  return siteFallback;
}

/**
 * Resolve the display image for a Listing (Event, Dining Special, Sale):
 * 1. Listing's own image_url if present and NOT expired (image_expires_at >= today or null)
 * 2. Linked business's resolved image (non-expired active photo -> business Custom Default Image)
 * 3. Site default fallback image (or null if siteFallback is null)
 */
export function resolveListingImage(
  listing,
  business = null,
  siteFallback = null,
  { allowPending = false, todayYmd = getTorontoTodayYMD() } = {}
) {
  const own = listing ? cleanImageUrl(listing.image_url, { allowPending }) : null;
  if (own && !isImageExpired(listing.image_expires_at, todayYmd)) {
    return own;
  }
  if (business) {
    const bizImg = resolveBusinessImage(business, null, todayYmd);
    if (bizImg) return bizImg;
  }
  return siteFallback;
}

/**
 * Return the active (non-expired) special notice / holiday hours string for a business, or null.
 */
export function getActiveSpecialNotice(business, todayYmd = getTorontoTodayYMD()) {
  if (!business) return null;
  const notice = String(business.special_notice || '').trim();
  if (!notice) return null;
  if (isImageExpired(business.special_notice_expires_at, todayYmd)) return null;
  return notice;
}
