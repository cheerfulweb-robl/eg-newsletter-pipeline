"""
Static SEO Hub & GeoJSON Snapshot Publisher for Welcome Community Maps (Bite 4).

Generates crawlable no-JS HTML hubs under website/christmas-lights/ and a public
GeoJSON/JSON snapshot from approved public projections only (never private data).
"""
from __future__ import annotations

import html
import json
from pathlib import Path
from typing import Any

from src.maps_clustering import cluster_displays

FORBIDDEN_PRIVATE_KEYS = ("private_address", "email_hash", "private_evidence", "private_details", "private_key")


def sanitize_public_display(d: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in d.items() if k not in FORBIDDEN_PRIVATE_KEYS}


def build_geojson(displays: list[dict[str, Any]]) -> dict[str, Any]:
    features = []
    for raw in displays:
        d = sanitize_public_display(raw)
        if d.get("public_lat") is None or d.get("public_lon") is None:
            continue
        features.append({
            "type": "Feature",
            "geometry": {
                "type": "Point",
                "coordinates": [float(d["public_lon"]), float(d["public_lat"])],
            },
            "properties": {
                "id": d.get("id"),
                "slug": d.get("slug"),
                "title": d.get("title"),
                "public_address_label": d.get("public_address_label"),
                "community_slug": d.get("community_slug"),
                "community_name": d.get("community_name"),
                "municipality": d.get("municipality"),
                "viewing_hours": d.get("viewing_hours"),
                "features": d.get("features") or [],
                "confirm_count": d.get("confirm_count") or 0,
                "last_confirmed_at": d.get("last_confirmed_at"),
            },
        })
    return {"type": "FeatureCollection", "features": features}


def render_hub_html(
    site_name: str,
    domain: str,
    municipality: str,
    hub_title: str,
    canonical_path: str,
    displays: list[dict[str, Any]],
    clusters: list[dict[str, Any]],
    indexable: bool = True,
) -> str:
    safe_displays = [sanitize_public_display(d) for d in displays]
    canonical_url = f"https://{domain}{canonical_path}"
    robots_meta = "index, follow" if indexable else "noindex, follow"
    desc = (
        f"Explore {len(safe_displays)} verified Christmas light displays in {hub_title}. "
        f"Free interactive map, viewing hours, driving directions, and community confirmations on {site_name}."
    )

    json_ld = json.dumps(
        {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            "name": f"{hub_title} — Christmas Lights Map 2026",
            "url": canonical_url,
            "description": desc,
            "mainEntity": {
                "@type": "ItemList",
                "numberOfItems": len(safe_displays),
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": idx + 1,
                        "name": d.get("title", "Holiday Light Display"),
                    }
                    for idx, d in enumerate(safe_displays[:50])
                ],
            },
        },
        ensure_ascii=False,
    ).replace("<", "\\u003c")

    items_html = "".join(
        f"<li><strong>{html.escape(str(d.get('title', '')))}</strong> — "
        f"{html.escape(str(d.get('public_address_label', '')))} "
        f"({html.escape(str(d.get('viewing_hours') or 'Evening hours'))})</li>"
        for d in safe_displays
    ) or "<li>No approved displays listed in this area yet.</li>"

    clusters_html = "".join(
        f"<li><strong>{html.escape(c['label'])}</strong> ({c['tier'].replace('_', ' ')})</li>"
        for c in clusters
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{html.escape(hub_title)} Christmas Lights Map 2026 | {html.escape(site_name)}</title>
  <meta name="description" content="{html.escape(desc)}">
  <meta name="robots" content="{robots_meta}">
  <link rel="canonical" href="{html.escape(canonical_url)}">
  <meta property="og:title" content="{html.escape(hub_title)} Christmas Lights Map 2026">
  <meta property="og:description" content="{html.escape(desc)}">
  <meta property="og:url" content="{html.escape(canonical_url)}">
  <script type="application/ld+json">{json_ld}</script>
</head>
<body style="font-family:system-ui,sans-serif;max-width:960px;margin:0 auto;padding:24px;color:#0f172a;">
  <p><a href="/christmas-lights">&larr; Open Interactive Christmas Lights Map</a></p>
  <h1>{html.escape(hub_title)} Christmas Lights Map 2026</h1>
  <p>{html.escape(desc)}</p>
  {f'<h2>Festive Streets &amp; Hotspots</h2><ul>{clusters_html}</ul>' if clusters_html else ''}
  <h2>Verified Displays ({len(safe_displays)})</h2>
  <ul>{items_html}</ul>
  <p style="margin-top:24px;font-size:13px;color:#475569;">
    Public road viewing only. Please obey local parking rules and respect residential neighbourhoods.
  </p>
</body>
</html>
"""


def publish_static_maps(
    website_dir: Path,
    site_name: str,
    domain: str,
    municipality: str,
    displays: list[dict[str, Any]],
    communities: list[dict[str, str]],
    min_indexable_displays: int = 3,
) -> list[Path]:
    """
    Writes GeoJSON snapshot + evergreen municipality hub + community hubs.
    Community pages with fewer than `min_indexable_displays` are marked `noindex, follow`.
    """
    out_root = website_dir / "christmas-lights"
    out_root.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []

    local_displays = [
        d for d in displays
        if (d.get("municipality") or "").lower() == municipality.lower()
    ]
    clusters = cluster_displays(local_displays)

    snap_path = out_root / "displays.geojson"
    snap_path.write_text(json.dumps(build_geojson(displays), ensure_ascii=False, indent=2), encoding="utf-8")
    written.append(snap_path)

    hub_path = out_root / "index.html"
    hub_path.write_text(
        render_hub_html(
            site_name=site_name,
            domain=domain,
            municipality=municipality,
            hub_title=municipality,
            canonical_path="/christmas-lights/",
            displays=local_displays,
            clusters=clusters,
            indexable=True,
        ),
        encoding="utf-8",
    )
    written.append(hub_path)

    for comm in communities:
        c_slug = comm["slug"]
        c_name = comm["name"]
        c_displays = [d for d in local_displays if d.get("community_slug") == c_slug]
        c_clusters = [c for c in clusters if c.get("community_slug") == c_slug]
        c_dir = out_root / c_slug
        c_dir.mkdir(parents=True, exist_ok=True)
        c_file = c_dir / "index.html"
        c_file.write_text(
            render_hub_html(
                site_name=site_name,
                domain=domain,
                municipality=municipality,
                hub_title=f"{c_name}, {municipality}",
                canonical_path=f"/christmas-lights/{c_slug}/",
                displays=c_displays,
                clusters=c_clusters,
                indexable=len(c_displays) >= min_indexable_displays,
            ),
            encoding="utf-8",
        )
        written.append(c_file)

    return written
