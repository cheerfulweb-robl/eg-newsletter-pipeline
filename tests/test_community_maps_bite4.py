import json
import tempfile
import unittest
from pathlib import Path

from src.maps_clustering import cluster_displays, cluster_tier
from src.maps_publisher import build_geojson, publish_static_maps, render_hub_html


class TestCommunityMapsBite4(unittest.TestCase):
    def test_cluster_tiers_and_distance_grouping(self):
        self.assertEqual(cluster_tier(3), "festive_street")
        self.assertEqual(cluster_tier(6), "hotspot")
        self.assertEqual(cluster_tier(11), "neighbourhood")
        self.assertEqual(cluster_tier(21), "destination")

        displays = [
            {"id": "1", "community_slug": "keswick", "community_name": "Keswick", "municipality": "Georgina", "public_lat": 44.2420, "public_lon": -79.4610, "status": "approved"},
            {"id": "2", "community_slug": "keswick", "community_name": "Keswick", "municipality": "Georgina", "public_lat": 44.2425, "public_lon": -79.4612, "status": "approved"},
            {"id": "3", "community_slug": "keswick", "community_name": "Keswick", "municipality": "Georgina", "public_lat": 44.2428, "public_lon": -79.4615, "status": "approved"},
            # Far away (>5km) -> should not join cluster
            {"id": "4", "community_slug": "keswick", "community_name": "Keswick", "municipality": "Georgina", "public_lat": 44.2900, "public_lon": -79.4200, "status": "approved"},
            # Hidden -> excluded
            {"id": "5", "community_slug": "keswick", "community_name": "Keswick", "municipality": "Georgina", "public_lat": 44.2421, "public_lon": -79.4611, "status": "hidden"},
        ]
        clusters = cluster_displays(displays, radius_meters=200.0, min_displays=3)
        self.assertEqual(len(clusters), 1)
        self.assertEqual(clusters[0]["display_count"], 3)
        self.assertEqual(clusters[0]["tier"], "festive_street")

    def test_static_publisher_strips_pii_and_marks_thin_pages_noindex(self):
        displays = [
            {
                "id": "d1",
                "slug": "test-display-1",
                "title": "Test Lights",
                "public_address_label": "Queensway S (Keswick)",
                "private_address": "123 Secret House",
                "email_hash": "secret_hash",
                "community_slug": "keswick",
                "community_name": "Keswick",
                "municipality": "Georgina",
                "public_lat": 44.242,
                "public_lon": -79.461,
            }
        ]
        geo = build_geojson(displays)
        self.assertEqual(len(geo["features"]), 1)
        self.assertNotIn("private_address", json.dumps(geo))
        self.assertNotIn("email_hash", json.dumps(geo))

        with tempfile.TemporaryDirectory() as tmp:
            written = publish_static_maps(
                website_dir=Path(tmp),
                site_name="Welcome Georgina",
                domain="welcomegeorgina.ca",
                municipality="Georgina",
                displays=displays,
                communities=[{"slug": "keswick", "name": "Keswick"}, {"slug": "sutton", "name": "Sutton"}],
                min_indexable_displays=3,
            )
            self.assertTrue((Path(tmp) / "christmas-lights" / "index.html").exists())
            keswick_html = (Path(tmp) / "christmas-lights" / "keswick" / "index.html").read_text(encoding="utf-8")
            self.assertIn('content="noindex, follow"', keswick_html)
            self.assertNotIn("123 Secret House", keswick_html)
            self.assertIn("application/ld+json", keswick_html)


if __name__ == "__main__":
    unittest.main()
