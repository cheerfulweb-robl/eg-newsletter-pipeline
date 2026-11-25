"""Copyright-safe image extraction, Pillow validation/resizing, and Supabase Storage caching."""

from __future__ import annotations

import hashlib
import io
import os
from typing import Any, Callable, Dict, Optional, Tuple
from urllib.parse import urljoin

import urllib.request
from PIL import Image

from .text_processor import extract_structured_metadata, load_site_config

ALLOWED_MIMES = {"image/jpeg", "image/png", "image/webp"}


def extract_candidate_image_url(raw_html: str, base_url: str = "") -> Optional[str]:
    """Extract og:image / twitter:image / schema.org image from municipal or partner HTML."""
    meta = extract_structured_metadata(raw_html)
    candidate = str(meta.get("image_url") or "").strip()
    if not candidate:
        return None
    if candidate.lower().endswith(".svg") or "googleusercontent.com/places" in candidate.lower():
        return None
    if base_url and not candidate.startswith(("http://", "https://")):
        candidate = urljoin(base_url, candidate)
    return candidate if candidate.startswith("https://") else None


def validate_and_optimize_image(
    image_bytes: bytes,
    content_type: str = "",
    max_width: int = 1200,
    min_dim: int = 200,
    quality: int = 82,
) -> Optional[Tuple[bytes, str, str]]:
    """Validate raster image dimensions/MIME, resize to <= max_width, and compress to WebP.

    Returns (optimized_bytes, mime_type, extension) or None if invalid/too small.
    """
    if not image_bytes:
        return None
    ctype = content_type.split(";")[0].strip().lower()
    if ctype and ctype not in ALLOWED_MIMES:
        return None

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            if img.format not in {"JPEG", "PNG", "WEBP"}:
                return None
            w, h = img.size
            if w < min_dim or h < min_dim:
                return None
            if w > max_width:
                ratio = max_width / float(w)
                img = img.resize((max_width, max(1, int(round(h * ratio)))), Image.Resampling.LANCZOS)
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            buf = io.BytesIO()
            img.save(buf, format="WEBP", quality=quality, method=6)
            return buf.getvalue(), "image/webp", "webp"
    except Exception:
        return None


def _upload_to_supabase_storage(
    object_path: str,
    data: bytes,
    mime_type: str,
    bucket: str = "event-images",
) -> Optional[str]:
    """Upload bytes to Supabase Storage when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set."""
    sb_url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    sb_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not sb_url or not sb_key:
        return None
    endpoint = f"{sb_url}/storage/v1/object/{bucket}/{object_path}"
    req = urllib.request.Request(
        endpoint,
        data=data,
        method="POST",
        headers={
            "apikey": sb_key,
            "Authorization": f"Bearer {sb_key}",
            "Content-Type": mime_type,
            "x-upsert": "true",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if 200 <= resp.status < 300:
                return f"{sb_url}/storage/v1/object/public/{bucket}/{object_path}"
    except Exception:
        return None
    return None


def process_item_image(
    item: Dict[str, Any],
    site_config: Optional[Dict[str, Any]] = None,
    fetch_fn: Optional[Callable[[str], Tuple[bytes, str]]] = None,
    upload_fn: Optional[Callable[[str, bytes, str], Optional[str]]] = None,
) -> Dict[str, Any]:
    """Validate, optimize, and optionally cache an item's image_url; fall back to brand.placeholderPng."""
    cfg = site_config if site_config is not None else load_site_config()
    out = dict(item)
    url = str(out.get("image_url") or "").strip()
    placeholder = (cfg.get("brand") or {}).get("placeholderPng")

    if not url or not url.startswith("https://") or "googleusercontent.com/places" in url.lower():
        if placeholder and not url:
            out["image_url"] = placeholder
        return out

    try:
        if fetch_fn is not None:
            raw_bytes, ctype = fetch_fn(url)
        else:
            req = urllib.request.Request(url, headers={"User-Agent": "WelcomeCommunityBot/1.0"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                if resp.status != 200:
                    raise ValueError(f"HTTP {resp.status}")
                ctype = resp.headers.get("Content-Type", "")
                raw_bytes = resp.read(6_000_000)
    except Exception:
        out["image_url"] = placeholder or None
        return out

    optimized = validate_and_optimize_image(raw_bytes, ctype)
    if not optimized:
        out["image_url"] = placeholder or None
        return out

    opt_bytes, mime_type, ext = optimized
    digest = hashlib.sha256(url.encode("utf-8")).hexdigest()[:16]
    obj_path = f"scraped/{digest}.{ext}"
    uploader = upload_fn or _upload_to_supabase_storage
    hosted_url = uploader(obj_path, opt_bytes, mime_type)
    if hosted_url:
        out["image_url"] = hosted_url
    return out
