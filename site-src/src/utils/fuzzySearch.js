/**
 * Forgiving, synonym-aware local search engine:
 * - Handles plurals ("bagels" <-> "bagel", "berries" <-> "berry")
 * - Forgives typos (1 edit for 5-7 chars, 2 edits for 8+ chars: "resturant", "brekfest", "gwillimbery")
 * - Phonetic & double-letter folding ("cofee" <-> "coffee", "piza" <-> "pizza", "peferlaw" <-> "pefferlaw", "ph" <-> "f")
 * - Compound word spacing ("Corner House" <-> "Cornerhouse")
 * - Everyday words & local synonyms ("food" -> restaurant/dining, "xmas" -> christmas, "haircut" -> salon, "eg" -> east gwillimbury)
 * - Strips conversational filler words ("best", "good", "cheap", "near", "me", "places", etc.) in multi-word queries
 * - Supports weighted fields ({ primary: 3x, secondary: 2x, body: 1x }) and menu_items indexing
 * - Falls back to ranked partial matches when a multi-word query finds zero full matches
 * - Generates "Did you mean...?" suggestions from live directory/listing candidates
 */

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'in', 'on', 'at', 'of', 'for', 'to', 'and', 'or', 'near', 'with', 'by', 'from',
  'is', 'are', 'was', 'be', 'my', 'our', 'your', 'this', 'that', 'any',
]);

// Conversational filler words stripped in multi-word queries (kept if user ONLY types one of them)
const CONVERSATIONAL_FILLER = new Set([
  'best', 'good', 'great', 'top', 'cheap', 'nice', 'open', 'now', 'around', 'local', 'nearby',
  'me', 'place', 'places', 'spot', 'spots', 'find', 'where', 'looking', 'want', 'need', 'get',
  'stuff', 'things', 'do', 'go', 'show', 'list', 'please', 'can', 'i', 'we',
]);

// Bidirectional / one-way synonym groups for everyday & local community terms.
// Exact/stem/typo matches always score higher than synonym matches.
const SYNONYM_GROUPS = [
  ['food', 'eat', 'eating', 'dinner', 'lunch', 'supper', 'grub', 'meal', 'meals', 'takeout', 'restaurant', 'dining', 'bistro', 'grill', 'diner', 'eatery', 'cafe', 'pub', 'pizzeria'],
  ['brekkie', 'brunch', 'breakfast', 'eggs', 'pancake', 'pancakes', 'waffle', 'waffles', 'diner', 'bakery', 'cafe'],
  ['drink', 'drinks', 'beer', 'pint', 'pints', 'cocktail', 'cocktails', 'wine', 'patio', 'bar', 'pub', 'tavern', 'brewery', 'winery', 'lounge', 'broiler'],
  ['coffee', 'latte', 'espresso', 'cappuccino', 'tea', 'donut', 'donuts', 'doughnut', 'doughnuts', 'pastry', 'pastries', 'cake', 'cakes', 'bakery', 'cafe'],
  ['pizza', 'pizzeria', 'pie'],
  ['burger', 'burgers', 'fries', 'grill', 'diner', 'pub'],
  ['wing', 'wings', 'pub', 'bar', 'grill', 'tavern'],
  ['xmas', 'christmas', 'santa', 'holiday', 'holidays', 'festive', 'winter', 'lights', 'yuletide'],
  ['nye', 'newyear', 'countdown', 'holiday'],
  ['kid', 'kids', 'child', 'children', 'toddler', 'toddlers', 'family', 'youth', 'camp', 'storytime', 'playground'],
  ['band', 'music', 'concert', 'concerts', 'dj', 'karaoke', 'trivia', 'comedy', 'show', 'shows', 'theatre', 'theater', 'arts', 'live'],
  ['deal', 'deals', 'discount', 'discounts', 'promo', 'promotion', 'promotions', 'clearance', 'bogo', 'sale', 'sales', 'bargain', 'special', 'specials', 'offer', 'offers'],
  ['shop', 'shopping', 'store', 'retail', 'boutique', 'market', 'markets', 'thrift', 'gift', 'gifts'],
  ['haircut', 'hair', 'barber', 'salon', 'stylist', 'nails', 'manicure', 'pedicure', 'spa', 'massage', 'beauty', 'wellness'],
  ['chiro', 'chiropractor', 'physio', 'physiotherapy', 'dentist', 'dental', 'doctor', 'clinic', 'pharmacy', 'gym', 'fitness', 'yoga', 'pilates', 'health', 'wellness'],
  ['car', 'cars', 'mechanic', 'garage', 'auto', 'automotive', 'tire', 'tires', 'oil', 'brake', 'brakes', 'detailing', 'towing', 'collision'],
  ['plumber', 'plumbing', 'electrician', 'electrical', 'hvac', 'furnace', 'roof', 'roofing', 'landscaping', 'lawn', 'snow', 'handyman', 'contractor', 'renovation', 'hardware', 'garden'],
  ['boat', 'boats', 'boating', 'marina', 'harbour', 'harbor', 'fishing', 'beach', 'lake', 'simcoe', 'kayak', 'paddle', 'marine', 'waterfront'],
  ['park', 'parks', 'trail', 'trails', 'hiking', 'golf', 'arena', 'rink', 'skating', 'swimming', 'pool', 'recreation', 'sports'],
  ['vet', 'veterinarian', 'veterinary', 'pet', 'pets', 'dog', 'dogs', 'cat', 'cats', 'groomer', 'grooming', 'kennel'],
  ['lawyer', 'legal', 'accountant', 'accounting', 'tax', 'realtor', 'realestate', 'insurance', 'mortgage', 'financial', 'professional'],
  ['hotel', 'motel', 'inn', 'resort', 'cottage', 'cottages', 'bnb', 'camping', 'campground', 'accommodation', 'tourism'],
  ['library', 'books', 'learning', 'tutor', 'tutoring', 'workshop', 'workshops', 'class', 'classes'],
  ['town', 'municipality', 'municipal', 'council', 'hall', 'government', 'civic'],
];

// Local York Region / Georgina / East Gwillimbury abbreviations & phrase aliases
const PHRASE_ALIASES = [
  [/\b(?:eg|e\s*g)\b/g, 'east gwillimbury'],
  [/\bhl\b/g, 'holland landing'],
  [/\bma\b/g, 'mount albert'],
  [/\bjp\b/g, 'jacksons point'],
  [/\bsw\b/g, 'sutton west'],
  [/\bwg\b/g, 'georgina'],
  [/\bfish\s*(?:&|and|n)\s*chips\b/g, 'fish chips'],
  [/\b(?:take[\s-]?out|carry[\s-]?out)\b/g, 'takeout'],
  [/\b(?:dine[\s-]?in|eat[\s-]?in)\b/g, 'eat in'],
  [/\bnew\s+year'?s?\b/g, 'newyear'],
  [/\breal\s+estate\b/g, 'realestate'],
];

const SYNONYM_LOOKUP = new Map();
for (const group of SYNONYM_GROUPS) {
  const stemmedGroup = Array.from(new Set(group.map((w) => stemWordRaw(w))));
  for (const w of stemmedGroup) {
    const existing = SYNONYM_LOOKUP.get(w) || new Set();
    for (const peer of stemmedGroup) {
      if (peer !== w) existing.add(peer);
    }
    SYNONYM_LOOKUP.set(w, existing);
  }
}

function stemWordRaw(word) {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && /(sses|xes|zes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) return word.slice(0, -1);
  return word;
}

export function normalizeText(s) {
  let out = String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!out) return '';
  for (const [re, rep] of PHRASE_ALIASES) {
    out = out.replace(re, rep);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Light English plural stemmer: berries -> berry, boxes -> box, bagels -> bagel. */
export function stem(word) {
  return stemWordRaw(word);
}

/**
 * Phonetic + double-letter fold so "cofee" <-> "coffee", "piza" <-> "pizza",
 * "peferlaw" <-> "pefferlaw", "phish" <-> "fish", "quik" <-> "quick".
 */
export function phoneticFold(word) {
  return String(word || '')
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/([a-z])\1+/g, '$1');
}

/** Damerau-Levenshtein edit distance (adjacent swaps count as 1 edit). */
export function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [];
  for (let i = 0; i <= a.length; i++) rows.push([i]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, rows[i - 2][j - 2] + 1);
      }
      rows[i][j] = v;
    }
  }
  return rows[a.length][b.length];
}

function allowedEdits(len) {
  if (len < 5) return 0; // short words (<5 chars) must match without loose typo noise
  if (len >= 8) return 2; // longer words forgive 2 typos ("resturant", "brekfest", "gwillimbery")
  return 1;
}

function queryTokens(query) {
  const all = normalizeText(query).split(' ').filter(Boolean);
  if (all.length <= 1) return all;
  const noStop = all.filter((w) => !STOP_WORDS.has(w));
  const meaningful = noStop.filter((w) => !CONVERSATIONAL_FILLER.has(w));
  if (meaningful.length > 0) return meaningful;
  if (noStop.length > 0) return noStop;
  return all;
}

function buildHaystack(text) {
  const norm = normalizeText(text);
  const words = norm ? norm.split(' ').filter(Boolean) : [];
  const stemmedWords = words.map(stem);
  const foldedWords = stemmedWords.map(phoneticFold);
  const stemmedSet = new Set(stemmedWords);
  const foldedSet = new Set(foldedWords);
  const compounds = [];
  for (let i = 0; i < words.length - 1; i++) {
    compounds.push(words[i] + words[i + 1]);
  }
  return { words, stemmedWords, foldedWords, stemmedSet, foldedSet, compounds };
}

function scoreTokenAgainstHaystack(token, nextToken, hay) {
  const { words, stemmedWords, foldedWords, stemmedSet, foldedSet, compounds } = hay;
  if (words.length === 0) return { matched: 0, score: 0, consumedTwo: false };

  // 1. Compound two-word join (e.g. "corner house" -> "cornerhouse")
  if (nextToken) {
    const pair = token + nextToken;
    if (pair.length >= 5 && words.some((w) => w === pair || w.startsWith(pair))) {
      return { matched: 2, score: 6, consumedTwo: true };
    }
  }

  const st = stem(token);
  const folded = phoneticFold(st);

  // 2. Exact / prefix match
  if (words.some((w) => w === token || (token.length >= 3 && w.startsWith(token)))) {
    return { matched: 1, score: 3.5, consumedTwo: false };
  }
  // 3. Stemmed exact / prefix match
  if (stemmedWords.some((w) => w === st || (st.length >= 3 && w.startsWith(st)))) {
    return { matched: 1, score: 2.8, consumedTwo: false };
  }
  // 4. Compound word match ("cornerhouse" -> "corner house")
  if (token.length >= 5 && compounds.some((c) => c === token || c.startsWith(token))) {
    return { matched: 1, score: 2.5, consumedTwo: false };
  }
  // 5. Phonetic / double-letter fold match ("piza" -> "pizza", "cofee" -> "coffee", "peferlaw" -> "pefferlaw")
  if (folded.length >= 4 && foldedSet.has(folded)) {
    return { matched: 1, score: 2.2, consumedTwo: false };
  }
  // 6. Edit-distance typo match (1 edit for 5-7 chars, 2 edits for 8+ chars)
  const edits = allowedEdits(st.length);
  if (edits > 0) {
    const hitDirect = stemmedWords.some((w) => editDistance(st, w, edits) <= edits);
    const hitFolded = !hitDirect && folded.length >= 5 && foldedWords.some((w) => editDistance(folded, w, 1) <= 1);
    if (hitDirect || hitFolded) {
      return { matched: 1, score: 1.6, consumedTwo: false };
    }
  }
  // 7. Everyday-word / local synonym match ("food" -> "restaurant", "xmas" -> "christmas", "haircut" -> "salon")
  const syns = SYNONYM_LOOKUP.get(st);
  if (syns) {
    for (const syn of syns) {
      if (stemmedSet.has(syn) || (syn.length >= 4 && stemmedWords.some((w) => w.startsWith(syn)))) {
        return { matched: 1, score: 1.0, consumedTwo: false };
      }
    }
  }

  return { matched: 0, score: 0, consumedTwo: false };
}

/** Score a single text against a query: { matched, total, score }. */
export function searchScore(text, query) {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return { matched: 0, total: 0, score: 1 };
  const hay = buildHaystack(text);

  let matched = 0;
  let score = 0;
  for (let i = 0; i < tokens.length; i++) {
    const res = scoreTokenAgainstHaystack(tokens[i], tokens[i + 1], hay);
    if (res.matched > 0) {
      matched += res.matched;
      score += res.score;
      if (res.consumedTwo) i += 1;
    }
  }
  return { matched, total: tokens.length, score };
}

/**
 * Weighted multi-field search score:
 * { primary (3x - name/title), secondary (2x - category/community/deal), body (1x - summary/menu/notes) }
 */
export function searchScoreWeighted(fields, query) {
  if (typeof fields === 'string' || fields == null) {
    return searchScore(fields, query);
  }
  const tokens = queryTokens(query);
  if (tokens.length === 0) return { matched: 0, total: 0, score: 1 };

  const primaryHay = buildHaystack(fields.primary || '');
  const secondaryHay = buildHaystack(fields.secondary || '');
  const bodyHay = buildHaystack(fields.body || '');

  let matched = 0;
  let score = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    const pRes = scoreTokenAgainstHaystack(tok, next, primaryHay);
    const sRes = scoreTokenAgainstHaystack(tok, next, secondaryHay);
    const bRes = scoreTokenAgainstHaystack(tok, next, bodyHay);

    const bestMatched = Math.max(pRes.matched, sRes.matched, bRes.matched);
    if (bestMatched > 0) {
      const consumedTwo =
        (pRes.consumedTwo && pRes.matched === bestMatched) ||
        (sRes.consumedTwo && sRes.matched === bestMatched) ||
        (bRes.consumedTwo && bRes.matched === bestMatched);
      matched += bestMatched;
      score += Math.max(pRes.score * 3, sRes.score * 2, bRes.score);
      if (consumedTwo) i += 1;
    }
  }
  return { matched, total: tokens.length, score };
}

/** Flatten saved directory_listings.menu_items into searchable text for Dining & Directory search. */
export function extractMenuSearchText(menuItems) {
  if (!menuItems || typeof menuItems !== 'object') return '';
  const parts = [];
  if (Array.isArray(menuItems.service_options)) {
    parts.push(menuItems.service_options.join(' '));
  }
  if (Array.isArray(menuItems.sections)) {
    for (const sec of menuItems.sections) {
      if (!sec) continue;
      if (sec.name) parts.push(sec.name);
      if (sec.title) parts.push(sec.title);
      if (sec.raw_text) parts.push(sec.raw_text);
      if (Array.isArray(sec.items)) {
        for (const it of sec.items) {
          if (!it) continue;
          if (it.name) parts.push(it.name);
          if (it.description) parts.push(it.description);
        }
      }
    }
  }
  return parts.join(' ');
}

/** True when every meaningful word in `query` matches `text` (exact, plural, phonetic, typo, or synonym). */
export function matchesQuery(text, query) {
  const res = searchScoreWeighted(text, query);
  return res.total === 0 || res.matched === res.total;
}

/**
 * Filter a list with forgiving search and metadata:
 * - Prefers items matching all meaningful query words, ranked by weighted score (primary > secondary > body; exact > stem > phonetic > typo > synonym).
 * - If a multi-word query finds zero full matches and `allowPartialFallback` is true,
 *   returns ranked partial matches (items matching at least half of query words, min score >= 1.5).
 */
export function filterByQueryWithMeta(items, query, getTextOrFields, { allowPartialFallback = true } = {}) {
  if (!Array.isArray(items)) return { items: [], isPartialFallback: false };
  const tokens = queryTokens(query);
  if (tokens.length === 0) return { items, isPartialFallback: false };

  const scored = [];
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const res = searchScoreWeighted(getTextOrFields(item), query);
    if (res.matched > 0) scored.push({ item, idx, ...res });
  }
  const full = scored.filter((s) => s.matched === s.total);
  if (full.length > 0) {
    full.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));
    return { items: full.map((s) => s.item), isPartialFallback: false };
  }

  if (allowPartialFallback && tokens.length >= 2) {
    const minMatched = Math.max(1, Math.ceil(tokens.length / 2));
    const partial = scored.filter((s) => s.matched >= minMatched && s.score >= 1.5);
    if (partial.length > 0) {
      partial.sort((a, b) => (b.matched - a.matched) || (b.score - a.score) || (a.idx - b.idx));
      return { items: partial.map((s) => s.item), isPartialFallback: true };
    }
  }

  return { items: [], isPartialFallback: false };
}

export function filterByQuery(items, query, getTextOrFields, options) {
  return filterByQueryWithMeta(items, query, getTextOrFields, options).items;
}

/**
 * Suggest up to `max` "Did you mean...?" candidate strings (business names, categories, keywords)
 * closest to a misspelled or zero-result query.
 */
export function suggestDidYouMean(query, candidates, max = 3) {
  const qNorm = normalizeText(query);
  if (!qNorm || qNorm.length < 3 || !Array.isArray(candidates) || candidates.length === 0) return [];
  const qTokens = queryTokens(qNorm);
  const qFold = phoneticFold(qNorm.replace(/\s+/g, ''));

  const seen = new Set();
  const ranked = [];

  for (const raw of candidates) {
    const label = String(raw || '').trim();
    if (!label || label.length < 3) continue;
    const cNorm = normalizeText(label);
    if (!cNorm || cNorm === qNorm || seen.has(cNorm)) continue;
    seen.add(cNorm);

    const cWords = cNorm.split(' ').filter(Boolean);
    const cFold = phoneticFold(cNorm.replace(/\s+/g, ''));

    // Whole-string similarity (great for business names like "Tatlows" vs "Tatlowz" or "Corner House")
    const wholeMax = Math.max(2, Math.floor(Math.max(qFold.length, cFold.length) * 0.35));
    const wholeDist = editDistance(qFold, cFold, wholeMax);
    let bestScore = wholeDist <= wholeMax ? (10 - wholeDist * 2.2) : 0;

    // Per-token similarity (catches "resturant" -> "Dining & Restaurant", "peferlaw" -> "Pefferlaw")
    for (const qt of qTokens) {
      const qtf = phoneticFold(stem(qt));
      if (qtf.length < 3) continue;
      for (const cw of cWords) {
        const cwf = phoneticFold(stem(cw));
        if (cwf.length < 3) continue;
        if (cwf === qtf || cwf.startsWith(qtf) || qtf.startsWith(cwf)) {
          bestScore = Math.max(bestScore, 7.5);
        } else {
          const maxD = cwf.length >= 7 || qtf.length >= 7 ? 2 : 1;
          const d = editDistance(qtf, cwf, maxD);
          if (d <= maxD) {
            bestScore = Math.max(bestScore, 6.5 - d * 1.8);
          }
        }
      }
    }

    if (bestScore >= 3.5) {
      ranked.push({ label, score: bestScore, len: label.length });
    }
  }

  ranked.sort((a, b) => (b.score - a.score) || (a.len - b.len));
  return ranked.slice(0, max).map((r) => r.label);
}
