"""
Deduplication and Event Fingerprinting Module for Welcome East Gwillimbury.
Combines RapidFuzz token-set similarity with date and location compatibility
to eliminate redundant listings from Town, Chamber, and community sources.
"""
from datetime import datetime
import re
from typing import Any, Dict, List, Optional, Tuple

try:
    from rapidfuzz import fuzz
    HAS_RAPIDFUZZ = True
except ImportError:
    import difflib
    HAS_RAPIDFUZZ = False

# Common prefixes, entity names, and noise tokens that cause near-duplicates
NOISE_PATTERNS = [
    re.compile(r"^(the\s+)?town\s+of\s+georgina\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^(the\s+)?town\s+of\s+georgina\s+", re.IGNORECASE),
    re.compile(r"^(the\s+)?town\s+of\s+east\s+gwillimbury\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^(the\s+)?town\s+of\s+east\s+gwillimbury\s+", re.IGNORECASE),
    re.compile(r"^georgina\s+chamber\s+of\s+commerce\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^central\s+york\s+chamber\s+of\s+commerce\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^georgina\s+public\s+library\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^east\s+gwillimbury\s+public\s+library\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^sutton\s+legion\s+(branch\s+356)?\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^stephen\s+leacock\s+theatre\s*[-:–—•]\s*", re.IGNORECASE),
    re.compile(r"^sltpa\s+presents?\s*[-:–—•]?\s*", re.IGNORECASE),
    re.compile(r"\bannual\b", re.IGNORECASE),
    re.compile(r"\bpresent(s)?\b", re.IGNORECASE),
]

_MONTH_NUM = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def _extract_month_day(date_str: str) -> Optional[Tuple[int, int]]:
    s = (date_str or "").strip().lower()
    m_iso = re.search(r"\b20\d{2}-(\d{2})-(\d{2})\b", s)
    if m_iso:
        return int(m_iso.group(1)), int(m_iso.group(2))
    m_txt = re.search(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b", s)
    if m_txt:
        return _MONTH_NUM[m_txt.group(1)[:3]], int(m_txt.group(2))
    m_dmy = re.search(r"\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b", s)
    if m_dmy:
        return _MONTH_NUM[m_dmy.group(2)[:3]], int(m_dmy.group(1))
    return None


def clean_title_for_comparison(title: str) -> str:
    """
    Cleans an event or news title by removing common organizational prefixes,
    smart quotes, emojis, punctuation, and normalizing whitespace.
    """
    if not title:
        return ""
    text = title.strip().replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    # Remove leading sale tag if present for fair title comparison
    if text.lower().startswith("[sale]"):
        text = text[6:].strip()
    for pat in NOISE_PATTERNS:
        text = pat.sub("", text)
    # Strip apostrophes so "Year's" and "Years" normalize identically, then normalize punctuation/emojis
    text = text.replace("'", "")
    text = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    return " ".join(text.split())


def compute_title_similarity(title_a: str, title_b: str) -> float:
    """
    Calculates token-set similarity between two titles (0.0 to 100.0).
    Uses RapidFuzz token_set_ratio when available, with a SequenceMatcher fallback.
    """
    clean_a = clean_title_for_comparison(title_a)
    clean_b = clean_title_for_comparison(title_b)

    if not clean_a or not clean_b:
        return 0.0
    if clean_a == clean_b:
        return 100.0

    if HAS_RAPIDFUZZ:
        return float(fuzz.token_set_ratio(clean_a, clean_b))

    # Pure Python fallback using token set matching with difflib
    tokens_a = set(clean_a.split())
    tokens_b = set(clean_b.split())
    intersection = tokens_a.intersection(tokens_b)
    if not intersection:
        return 0.0
    if len(intersection) == min(len(tokens_a), len(tokens_b)) and len(intersection) >= 2:
        return 100.0
    jaccard = len(intersection) / len(tokens_a.union(tokens_b))
    sm_ratio = difflib.SequenceMatcher(None, clean_a, clean_b).ratio()
    return max(jaccard * 100.0, sm_ratio * 100.0)


def are_dates_compatible(date_a: str, date_b: str) -> bool:
    """
    Checks if two date strings refer to the same event or can be considered compatible.
    If both strings have clear and conflicting calendar dates (e.g. 'Nov 14' vs 'Nov 21'),
    they are considered distinct (not duplicates).
    """
    d_a = (date_a or "").strip().lower()
    d_b = (date_b or "").strip().lower()

    if not d_a or not d_b:
        return True
    if d_a == d_b:
        return True
    if "ongoing" in d_a or "ongoing" in d_b or "drop-in" in d_a or "drop-in" in d_b:
        return True

    # Look for matching day names (e.g. 'Every Tuesday' vs 'Tuesday, Nov 10')
    weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    days_a = [w for w in weekdays if w in d_a]
    days_b = [w for w in weekdays if w in d_b]
    if days_a and days_b and set(days_a).intersection(set(days_b)):
        return True

    # Check for extractable YYYY-MM-DD, Month Day, or Day Month patterns
    md_a = _extract_month_day(d_a)
    md_b = _extract_month_day(d_b)
    if md_a and md_b:
        return md_a == md_b

    # If neither specific conflict found, treat as compatible if title similarity is very high
    return True


def is_fuzzy_duplicate(
    candidate_title: str,
    candidate_date: str,
    existing_items: List[Dict[str, Any]],
    threshold: float = 85.0,
) -> Tuple[bool, Optional[Dict[str, Any]], float]:
    """
    Determines whether a candidate event is a duplicate of any item in existing_items.
    Checks ALL items above threshold for date compatibility (not just the single first match).
    Returns: (is_duplicate, matched_item, similarity_score)
    """
    if not candidate_title:
        return False, None, 0.0

    best_compat_score = 0.0
    best_compat_match = None
    best_any_score = 0.0

    for item in existing_items:
        existing_title = item.get("title") or ""
        if not existing_title:
            continue

        score = compute_title_similarity(candidate_title, existing_title)
        if score > best_any_score:
            best_any_score = score
        if score >= threshold:
            existing_date = item.get("event_start_date") or item.get("date") or item.get("event_date_label") or ""
            if are_dates_compatible(candidate_date, existing_date) and score > best_compat_score:
                best_compat_score = score
                best_compat_match = item

    if best_compat_match is not None:
        return True, best_compat_match, best_compat_score

    return False, None, best_any_score


def deduplicate_events(
    items: List[Dict[str, Any]],
    threshold: float = 85.0,
) -> Tuple[List[Dict[str, Any]], int]:
    """
    Filters a list of scraped event/deal items, removing duplicates based on RapidFuzz
    similarity and date compatibility. Returns (deduplicated_list, duplicates_removed_count).
    """
    unique_items: List[Dict[str, Any]] = []
    removed_count = 0

    for item in items:
        title = item.get("title", "")
        date = item.get("date", "") or item.get("event_date_label", "")

        is_dup, matched, score = is_fuzzy_duplicate(title, date, unique_items, threshold=threshold)
        if is_dup and matched:
            removed_count += 1
            # Optionally enrich the existing item with more details if the current has more
            if len(item.get("summary", "")) > len(matched.get("summary", "")):
                matched["summary"] = item["summary"]
            if not matched.get("link") and item.get("link"):
                matched["link"] = item["link"]
        else:
            unique_items.append(item)

    return unique_items, removed_count
