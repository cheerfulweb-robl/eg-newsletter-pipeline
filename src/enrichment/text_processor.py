"""Text extraction, normalization, classification, and fuzzy deduplication for scraped items."""

from __future__ import annotations

import html
import json
import re
from datetime import datetime
from difflib import SequenceMatcher
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

try:
    from rapidfuzz import fuzz as _rf_fuzz
except ImportError:  # pragma: no cover
    _rf_fuzz = None

TORONTO_TZ = ZoneInfo("America/Toronto")
ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG_PATH = ROOT_DIR / "site.config.json"

_BOILERPLATE_RE = re.compile(
    r"\b(skip to (main )?content|cookie policy|privacy policy|all rights reserved|subscribe now|read more|learn more)\b",
    re.IGNORECASE,
)
_TAG_RE = re.compile(r"<[^>]+>")
_PHONE_RE = re.compile(r"(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b")
_POSTAL_RE = re.compile(r"\b([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])\s?(\d[ABCEGHJ-NPRSTV-Z]\d)\b", re.IGNORECASE)

_CATEGORY_KEYWORDS: List[Tuple[str, Tuple[str, ...]]] = [
    ("dining", ("restaurant", "dining", "bistro", "cafe", "coffee", "bakery", "brunch", "dinner", "pub", "menu")),
    ("retail_sale", ("sale", "clearance", "discount", "bogo", "promo", "special offer", "sidewalk sale")),
    ("arts_culture", ("art", "gallery", "museum", "theatre", "theater", "concert", "music", "exhibit", "craft")),
    ("sports_rec", ("hockey", "skate", "swim", "yoga", "fitness", "hike", "trail", "golf", "tournament", "marathon")),
]


def load_site_config(path: Optional[Path] = None) -> Dict[str, Any]:
    """Load site.config.json if present; return empty dict otherwise."""
    target = path or DEFAULT_CONFIG_PATH
    if target.is_file():
        try:
            return json.loads(target.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


class _MetaAndJsonLdParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.json_ld_blocks: List[str] = []
        self.meta: Dict[str, str] = {}
        self.times: List[str] = []
        self._in_json_ld = False
        self._buf: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        if t == "script" and attr_map.get("type", "").lower() == "application/ld+json":
            self._in_json_ld = True
            self._buf = []
        elif t == "meta":
            key = (attr_map.get("property") or attr_map.get("name") or "").lower()
            val = attr_map.get("content", "").strip()
            if key and val and key not in self.meta:
                self.meta[key] = val
        elif t == "time":
            dt = attr_map.get("datetime", "").strip()
            if dt:
                self.times.append(dt)

    def handle_data(self, data: str) -> None:
        if self._in_json_ld:
            self._buf.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "script" and self._in_json_ld:
            self._in_json_ld = False
            raw = "".join(self._buf).strip()
            if raw:
                self.json_ld_blocks.append(raw)


def extract_structured_metadata(raw_html: str) -> Dict[str, Any]:
    """Extract JSON-LD Event/LocalBusiness fields, OpenGraph/Twitter meta tags, and <time> elements."""
    if not raw_html:
        return {}
    parser = _MetaAndJsonLdParser()
    try:
        parser.feed(raw_html)
    except Exception:
        return {}

    out: Dict[str, Any] = {
        "title": parser.meta.get("og:title") or parser.meta.get("twitter:title") or "",
        "description": parser.meta.get("og:description") or parser.meta.get("description") or "",
        "image_url": parser.meta.get("og:image") or parser.meta.get("twitter:image") or "",
        "times": parser.times,
    }

    for block in parser.json_ld_blocks:
        try:
            data = json.loads(block)
        except Exception:
            continue
        candidates = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for obj in candidates:
            if not isinstance(obj, dict):
                continue
            otype = str(obj.get("@type") or "").lower()
            if "event" in otype or "business" in otype or "organization" in otype:
                out.setdefault("schema_type", obj.get("@type"))
                out["title"] = obj.get("name") or out["title"]
                out["description"] = obj.get("description") or out["description"]
                if obj.get("startDate"):
                    out["start_date"] = str(obj["startDate"])
                if obj.get("endDate"):
                    out["end_date"] = str(obj["endDate"])
                loc = obj.get("location")
                if isinstance(loc, dict):
                    out["venue_name"] = loc.get("name") or ""
                    addr = loc.get("address")
                    if isinstance(addr, dict):
                        parts = [addr.get("streetAddress"), addr.get("addressLocality"), addr.get("addressRegion"), addr.get("postalCode")]
                        out["address"] = ", ".join(str(p).strip() for p in parts if p)
                    elif isinstance(addr, str):
                        out["address"] = addr
                img = obj.get("image")
                if isinstance(img, list) and img:
                    img = img[0]
                if isinstance(img, dict):
                    img = img.get("url")
                if isinstance(img, str) and img.strip():
                    out["image_url"] = img.strip()
                break
    return out


def clean_text(text: Optional[str]) -> str:
    """Strip HTML tags/entities, navigation boilerplate, and extra whitespace."""
    if not text:
        return ""
    s = html.unescape(str(text))
    s = _TAG_RE.sub(" ", s)
    s = _BOILERPLATE_RE.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


def extract_canadian_phone(text: Optional[str]) -> Optional[str]:
    """Extract and format the first Canadian phone number as (NPA) NXX-XXXX."""
    if not text:
        return None
    m = _PHONE_RE.search(text)
    if not m:
        return None
    return f"({m.group(1)}) {m.group(2)}-{m.group(3)}"


def extract_postal_code(text: Optional[str]) -> Optional[str]:
    """Extract and format the first Canadian postal code as A1A 1A1."""
    if not text:
        return None
    m = _POSTAL_RE.search(text)
    if not m:
        return None
    return f"{m.group(1).upper()} {m.group(2).upper()}"


def _parse_iso_date(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    s = str(raw).strip()
    m = re.match(r"^(\d{4}-\d{2}-\d{2})", s)
    if m:
        return m.group(1)
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone(TORONTO_TZ)
        return dt.strftime("%Y-%m-%d")
    except Exception:
        return None


def normalize_dates(
    start_raw: Optional[str],
    end_raw: Optional[str] = None,
    recurrence_raw: Optional[str] = None,
) -> Dict[str, Optional[str]]:
    """Normalize start/end dates to America/Toronto YYYY-MM-DD.

    Single-day events set expires_after = event_start_date; recurring events leave
    expires_after as None unless an explicit end date is provided.
    """
    start_date = _parse_iso_date(start_raw)
    end_date = _parse_iso_date(end_raw)
    is_recurring = bool(recurrence_raw and str(recurrence_raw).strip())
    if start_date and not end_date and not is_recurring:
        end_date = start_date
    return {
        "event_start_date": start_date,
        "expires_after": end_date,
        "recurrence_rule": str(recurrence_raw).strip() if is_recurring else None,
    }


def build_summary(text: Optional[str], max_len: int = 220) -> str:
    """Create a clean 1-2 sentence summary capped at max_len characters."""
    cleaned = clean_text(text)
    if len(cleaned) <= max_len:
        return cleaned
    sentences = re.split(r"(?<=[.!?])\s+", cleaned)
    out = ""
    for sent in sentences:
        candidate = f"{out} {sent}".strip() if out else sent
        if len(candidate) <= max_len:
            out = candidate
        else:
            break
    if out:
        return out
    return cleaned[: max_len - 1].rstrip() + "…"


def classify_and_tag(item: Dict[str, Any], site_config: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Auto-map category and flag Out of Area locations using site.config.json."""
    cfg = site_config if site_config is not None else load_site_config()
    enriched = dict(item)
    haystack = " ".join(
        str(enriched.get(k) or "") for k in ("title", "summary", "description", "category")
    ).lower()

    if not enriched.get("category") or enriched.get("category") == "community_events":
        for cat, keywords in _CATEGORY_KEYWORDS:
            if any(kw in haystack for kw in keywords):
                enriched["category"] = cat
                break
        else:
            enriched.setdefault("category", "community_events")

    loc = str(enriched.get("location") or "").lower()
    municipality = str(cfg.get("municipality") or "East Gwillimbury").lower()
    out_of_area = [str(t).lower() for t in (cfg.get("outOfAreaTowns") or [])]
    if loc and any(t in loc for t in out_of_area) and municipality not in loc:
        enriched["community"] = "Out of Area"
        enriched["is_out_of_area"] = True
    return enriched


def _title_similarity(a: str, b: str) -> float:
    if _rf_fuzz is not None:
        return float(_rf_fuzz.token_sort_ratio(a, b))
    return SequenceMatcher(None, a.lower(), b.lower()).ratio() * 100.0


def deduplicate_items(items: List[Dict[str, Any]], threshold: float = 88.0) -> List[Dict[str, Any]]:
    """Merge near-duplicate scraped events sharing date and fuzzy title >= threshold."""
    kept: List[Dict[str, Any]] = []
    for item in items:
        title = clean_text(item.get("title"))
        date_key = str(item.get("event_start_date") or item.get("date_label") or "").strip().lower()
        venue = clean_text(item.get("location") or item.get("business_name")).lower()
        matched = False
        for existing in kept:
            ex_date = str(existing.get("event_start_date") or existing.get("date_label") or "").strip().lower()
            ex_venue = clean_text(existing.get("location") or existing.get("business_name")).lower()
            if date_key != ex_date:
                continue
            if venue and ex_venue and venue != ex_venue and _title_similarity(venue, ex_venue) < 75.0:
                continue
            if _title_similarity(title, clean_text(existing.get("title"))) >= threshold:
                if len(clean_text(item.get("summary"))) > len(clean_text(existing.get("summary"))):
                    existing["summary"] = build_summary(item.get("summary"))
                if not existing.get("image_url") and item.get("image_url"):
                    existing["image_url"] = item["image_url"]
                matched = True
                break
        if not matched:
            kept.append(dict(item))
    return kept


def enrich_text_item(item: Dict[str, Any], raw_html: str = "", site_config: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Run full text extraction, cleanup, date/contact normalization, and classification on one item."""
    meta = extract_structured_metadata(raw_html) if raw_html else {}
    out = dict(item)
    out["title"] = clean_text(out.get("title") or meta.get("title"))
    raw_desc = out.get("summary") or out.get("description") or meta.get("description") or ""
    out["summary"] = build_summary(raw_desc)

    dates = normalize_dates(
        out.get("event_start_date") or meta.get("start_date"),
        out.get("expires_after") or meta.get("end_date"),
        out.get("recurrence_rule"),
    )
    out.update(dates)

    if not out.get("location") and meta.get("address"):
        out["location"] = clean_text(meta["address"])
    if not out.get("contact_phone"):
        phone = extract_canadian_phone(raw_desc + " " + clean_text(raw_html[:4000]))
        if phone:
            out["contact_phone"] = phone
    if not out.get("image_url") and meta.get("image_url"):
        out["image_url"] = meta["image_url"]

    return classify_and_tag(out, site_config=site_config)
