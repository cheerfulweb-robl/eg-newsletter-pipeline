"""Scraper text & image enrichment package (driven by site.config.json)."""

from .text_processor import (
    build_summary,
    classify_and_tag,
    clean_text,
    deduplicate_items,
    enrich_text_item,
    extract_canadian_phone,
    extract_postal_code,
    extract_structured_metadata,
    load_site_config,
    normalize_dates,
)
from .image_processor import (
    extract_candidate_image_url,
    process_item_image,
    validate_and_optimize_image,
)

__all__ = [
    "build_summary",
    "classify_and_tag",
    "clean_text",
    "deduplicate_items",
    "enrich_text_item",
    "extract_canadian_phone",
    "extract_postal_code",
    "extract_structured_metadata",
    "extract_candidate_image_url",
    "load_site_config",
    "normalize_dates",
    "process_item_image",
    "validate_and_optimize_image",
]
