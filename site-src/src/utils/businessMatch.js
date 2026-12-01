// Shared canonical business name matching for linking events, dining specials,
// and store sales to their existing directory_listings business profiles.

const TOWN_ONLY_KEYS = new Set([
  'georgina', 'keswick', 'sutton', 'suttonwest', 'jacksonspoint', 'pefferlaw',
  'willowbeach', 'udora', 'baldwin', 'virginia', 'portbolster', 'belhaven', 'rochespoint',
  'eastgwillimbury', 'hollandlanding', 'mountalbert', 'queensville', 'sharon',
  'riverdrivepark', 'holt', 'franklin', 'brownhill', 'ravenshoe', 'zephyr', 'newmarket', 'ontario',
]);

const TRAILING_TOWN_RE = /\s*(?:[-–—,|]\s*|\s+)\b(holland landing|east gwillimbury|mount albert|queensville|sharon|river drive park|keswick|sutton west|sutton|jackson'?s point|pefferlaw|willow beach|udora|baldwin|virginia|port bolster|newmarket|georgina|ontario|on)\s*$/i;

const TRAILING_SUFFIX_RE = /\s*(?:[-–—,|]\s*|\s+)\b(pub\s*(?:&|and)\s*restaurant|restaurant\s*(?:&|and)\s*bar|bar\s*(?:&|and)\s*grill|broiler\s*(?:&|and)?\s*bar|tap\s*(?:&|and)\s*kitchen|kitchen\s*(?:\+|&|and)\s*grill|pancake\s*(?:&|and)\s*breakfast\s*house|pancake\s*house|tavern\s*(?:&|and)\s*grill|pub\s*(?:&|and)\s*grill|bar\s*(?:&|and)\s*lounge|restaurant|bistro|broiler|pub|grill|tavern|pizzeria|cafe|café|bakery|diner|eatery|bar|lounge|inc\.?|ltd\.?|llc\.?)\s*$/i;

function compactKey(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Strip leading "The ", parentheticals, trailing town names, and trailing
 * hospitality/legal suffixes — stopping if further stripping would leave a
 * bare town name or fewer than 4 alphanumeric characters.
 */
export function coreBusinessSearchTerm(name) {
  let s = String(name || '').trim();
  if (!s) return '';
  s = s.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const withoutLeadThe = s.replace(/^the\s+/i, '').trim();
  if (compactKey(withoutLeadThe).length >= 4 && !TOWN_ONLY_KEYS.has(compactKey(withoutLeadThe))) {
    s = withoutLeadThe;
  }

  for (let pass = 0; pass < 3; pass++) {
    const before = s;
    const noTown = s.replace(TRAILING_TOWN_RE, '').trim();
    const noTownKey = compactKey(noTown);
    if (noTown && noTown !== s && noTownKey.length >= 4 && !TOWN_ONLY_KEYS.has(noTownKey)) {
      s = noTown;
    }
    const noSuffix = s.replace(TRAILING_SUFFIX_RE, '').trim();
    const noSuffixKey = compactKey(noSuffix);
    if (noSuffix && noSuffix !== s && noSuffixKey.length >= 4 && !TOWN_ONLY_KEYS.has(noSuffixKey)) {
      s = noSuffix;
    }
    if (s === before) break;
  }

  return compactKey(s).length >= 4 ? s : String(name || '').trim();
}

export function normalizeBusinessMatchKey(name) {
  const core = coreBusinessSearchTerm(name);
  return compactKey(core) || compactKey(name);
}

/**
 * True when two business names refer to the same local business
 * (e.g. "Tipsy Goose Bar & Grill" and "Tipsy Goose Holland Landing",
 * or "Lake Simcoe Arms" and "Lake Simcoe Arms Pub & Restaurant").
 */
export function businessesMatch(nameA, nameB) {
  const a = String(nameA || '').trim();
  const b = String(nameB || '').trim();
  if (!a || !b) return false;
  if (a.toLowerCase() === b.toLowerCase()) return true;
  const keyA = normalizeBusinessMatchKey(a);
  const keyB = normalizeBusinessMatchKey(b);
  if (keyA.length < 4 || keyB.length < 4) return false;
  return keyA === keyB;
}

/**
 * Build an apostrophe-tolerant SQL ILIKE fragment (without outer % wildcards)
 * so "Tatlows" and "Tatlow's" match each other in Supabase ILIKE queries.
 */
export function apostropheTolerantLike(term) {
  const escaped = String(term || '').trim().replace(/[\\%_]/g, '\\$&');
  return escaped
    .replace(/['’]/g, '%')
    .replace(/\b([a-zA-Z]{4,})s\b/g, '$1%s')
    .replace(/%+/g, '%');
}
