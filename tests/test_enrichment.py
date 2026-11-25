"""Unit tests for src.enrichment (JSON-LD parsing, date normalization, fuzzy dedup, image validation)."""

import io
import unittest

from PIL import Image

from src.enrichment import (
    build_summary,
    classify_and_tag,
    clean_text,
    deduplicate_items,
    enrich_text_item,
    extract_candidate_image_url,
    extract_canadian_phone,
    extract_postal_code,
    extract_structured_metadata,
    normalize_dates,
    process_item_image,
    validate_and_optimize_image,
)


def _make_png_bytes(width: int, height: int, color=(20, 90, 160)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="PNG")
    return buf.getvalue()


class TestTextProcessor(unittest.TestCase):
    def test_extract_structured_metadata_json_ld_and_og(self):
        html_doc = """
        <html><head>
          <meta property="og:image" content="https://example.ca/poster.jpg" />
          <script type="application/ld+json">
          {
            "@type": "Event",
            "name": "Holland Landing Waterfront Market",
            "startDate": "2026-12-05T10:00:00-05:00",
            "location": {
              "@type": "Place",
              "name": "Community Centre",
              "address": {"streetAddress": "19513 Yonge St", "addressLocality": "Holland Landing", "addressRegion": "ON"}
            }
          }
          </script>
        </head></html>
        """
        meta = extract_structured_metadata(html_doc)
        self.assertEqual(meta["title"], "Holland Landing Waterfront Market")
        self.assertEqual(meta["start_date"], "2026-12-05T10:00:00-05:00")
        self.assertIn("19513 Yonge St", meta["address"])
        self.assertEqual(meta["image_url"], "https://example.ca/poster.jpg")

    def test_normalize_dates_single_vs_recurring(self):
        single = normalize_dates("2026-12-12T18:00:00-05:00")
        self.assertEqual(single["event_start_date"], "2026-12-12")
        self.assertEqual(single["expires_after"], "2026-12-12")

        rec = normalize_dates("2026-12-01", None, "Every Tuesday")
        self.assertEqual(rec["event_start_date"], "2026-12-01")
        self.assertIsNone(rec["expires_after"])
        self.assertEqual(rec["recurrence_rule"], "Every Tuesday")

    def test_clean_text_phone_postal_and_summary(self):
        raw = "<p>Skip to main content &amp; join us at 123 Main St, L9N 1A1! Call 905-555-0199. Learn more.</p>"
        cleaned = clean_text(raw)
        self.assertNotIn("Skip to main content", cleaned)
        self.assertEqual(extract_canadian_phone(cleaned), "(905) 555-0199")
        self.assertEqual(extract_postal_code(cleaned), "L9N 1A1")
        self.assertLessEqual(len(build_summary(cleaned * 5, max_len=220)), 220)

    def test_classify_and_out_of_area_tagging(self):
        cfg = {"municipality": "East Gwillimbury", "outOfAreaTowns": ["newmarket", "aurora"]}
        item = {"title": "Newmarket Jazz Night", "location": "100 Main St, Newmarket, ON", "summary": "Live music"}
        tagged = classify_and_tag(item, site_config=cfg)
        self.assertEqual(tagged["community"], "Out of Area")
        self.assertTrue(tagged["is_out_of_area"])
        self.assertEqual(tagged["category"], "arts_culture")

    def test_deduplicate_items_merges_near_duplicates(self):
        items = [
            {"title": "Mount Albert Farmers Market", "event_start_date": "2026-12-05", "location": "Mount Albert", "summary": "Short"},
            {"title": "Mount Albert Farmer's Market!", "event_start_date": "2026-12-05", "location": "Mount Albert", "summary": "Much longer description with details.", "image_url": "https://example.ca/a.jpg"},
        ]
        deduped = deduplicate_items(items, threshold=88.0)
        self.assertEqual(len(deduped), 1)
        self.assertEqual(deduped[0]["image_url"], "https://example.ca/a.jpg")


class TestImageProcessor(unittest.TestCase):
    def test_rejects_svg_and_google_places(self):
        self.assertIsNone(extract_candidate_image_url('<meta property="og:image" content="https://example.ca/logo.svg">'))
        self.assertIsNone(extract_candidate_image_url('<meta property="og:image" content="https://lh3.googleusercontent.com/places/abc">'))

    def test_validate_and_optimize_resizes_and_rejects_tiny_icons(self):
        tiny = _make_png_bytes(64, 64)
        self.assertIsNone(validate_and_optimize_image(tiny, "image/png"))

        large = _make_png_bytes(1600, 900)
        res = validate_and_optimize_image(large, "image/png", max_width=1200)
        self.assertIsNotNone(res)
        opt_bytes, mime, ext = res
        self.assertEqual(mime, "image/webp")
        self.assertEqual(ext, "webp")
        with Image.open(io.BytesIO(opt_bytes)) as img:
            self.assertEqual(img.size[0], 1200)
            self.assertEqual(img.size[1], 675)

    def test_process_item_image_uploads_and_falls_back_to_placeholder(self):
        cfg = {"brand": {"placeholderPng": "/placeholder-eg-500x500.png"}}
        good_png = _make_png_bytes(400, 300)
        uploaded = {}

        def fake_fetch(_url):
            return good_png, "image/png"

        def fake_upload(path, data, mime):
            uploaded["path"] = path
            uploaded["mime"] = mime
            return f"https://cdn.example.ca/event-images/{path}"

        res = process_item_image(
            {"title": "Event", "image_url": "https://example.ca/flyer.png"},
            site_config=cfg,
            fetch_fn=fake_fetch,
            upload_fn=fake_upload,
        )
        self.assertTrue(res["image_url"].startswith("https://cdn.example.ca/event-images/scraped/"))

        fallback = process_item_image({"title": "No Img", "image_url": ""}, site_config=cfg)
        self.assertEqual(fallback["image_url"], "/placeholder-eg-500x500.png")


if __name__ == "__main__":
    unittest.main()
