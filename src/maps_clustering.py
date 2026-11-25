"""
Neighbourhood clustering & tiering for Welcome Community Maps (Bite 4).

Groups approved, active displays into festive streets / hotspots / neighbourhoods
using haversine distance (default 200m radius, min 3 distinct properties).
Never invents counts or exposes private residential addresses.
"""
from __future__ import annotations

import math
import re
from typing import Any


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def cluster_tier(count: int) -> str:
    if count >= 21:
        return "destination"
    if count >= 11:
        return "neighbourhood"
    if count >= 6:
        return "hotspot"
    return "festive_street"


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:64] or "cluster"


def cluster_displays(
    displays: list[dict[str, Any]],
    radius_meters: float = 200.0,
    min_displays: int = 3,
) -> list[dict[str, Any]]:
    """
    Deterministic connected-component / DBSCAN-style clustering over approved displays.
    Groups displays within `radius_meters` within the same community_slug.
    """
    active = [
        d for d in displays
        if d.get("status", "approved") == "approved"
        and d.get("public_lat") is not None
        and d.get("public_lon") is not None
    ]
    n = len(active)
    visited = [False] * n
    clusters: list[dict[str, Any]] = []

    for i in range(n):
        if visited[i]:
            continue
        # BFS connected component within same community
        queue = [i]
        visited[i] = True
        component: list[dict[str, Any]] = []
        while queue:
            idx = queue.pop(0)
            cur = active[idx]
            component.append(cur)
            for j in range(n):
                if visited[j]:
                    continue
                cand = active[j]
                if cand.get("community_slug") != cur.get("community_slug"):
                    continue
                dist = haversine_meters(
                    float(cur["public_lat"]),
                    float(cur["public_lon"]),
                    float(cand["public_lat"]),
                    float(cand["public_lon"]),
                )
                if dist <= radius_meters:
                    visited[j] = True
                    queue.append(j)

        if len(component) < min_displays:
            continue

        avg_lat = round(sum(float(d["public_lat"]) for d in component) / len(component), 5)
        avg_lon = round(sum(float(d["public_lon"]) for d in component) / len(component), 5)
        comm_name = component[0].get("community_name") or component[0].get("community_slug") or "Local"
        comm_slug = component[0].get("community_slug") or "local"
        tier = cluster_tier(len(component))
        label = f"{comm_name} {tier.replace('_', ' ').title()} ({len(component)} displays)"
        clusters.append({
            "slug": slugify(f"{comm_slug}-{tier}-{len(clusters) + 1}"),
            "label": label,
            "community_slug": comm_slug,
            "community_name": comm_name,
            "municipality": component[0].get("municipality", ""),
            "tier": tier,
            "display_count": len(component),
            "entry_lat": avg_lat,
            "entry_lon": avg_lon,
            "display_ids": [d["id"] for d in component if d.get("id")],
        })

    clusters.sort(key=lambda c: (-c["display_count"], c["label"]))
    return clusters
