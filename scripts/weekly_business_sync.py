"""Weekly Business Sync: crawl verified directory_listings, classify into Dining (with Special Offer flag),
dated Events, and active Sales, and detect new / same / removed content in Supabase.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup

DINING_KEYWORDS = (
    "restaurant", "cafe", "coffee", "bakery", "bistro", "pub", "grill", "pizza",
    "pizzeria", "diner", "eatery", "sushi", "thai", "indian", "italian", "chinese",
    "burger", "taco", "ice cream", "gelato", "patio", "menu", "dining", "takeout",
    "brewery", "winery", "catering", "deli", "bar & grill", "food",
)
OFFER_RE = re.compile(
    r"(\b\d{1,2}%\s*off\b|\bhappy hour\b|\bdaily special\b|\bweekly special\b|"
    r"\blunch special\b|\bdinner special\b|\bbogo\b|\bbuy one get one\b|"
    r"\bcombo deal\b|\bfamily meal\b|\bspecial offer\b)",
    re.I,
)
DEFAULT_DINING_TITLE = "Regular Menu & Dining Info"


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:60] or "listing"


def fetch_page_text(url: str, timeout: int = 12) -> str:
    resp = requests.get(
        url,
        timeout=timeout,
        headers={"User-Agent": "WelcomeLocalDirectoryBot/1.0 (+https://welcomeeg.ca)"},
    )
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True)).strip()
    return text[:8000]


def heuristic_classify(biz: dict[str, Any], page_text: str) -> dict[str, Any]:
    blob = " ".join([
        str(biz.get("name") or ""),
        str(biz.get("category") or ""),
        str(biz.get("notes") or ""),
        page_text[:2500],
    ]).lower()
    is_dining = any(k in blob for k in DINING_KEYWORDS)
    offer_match = OFFER_RE.search(page_text)
    offer_text = ""
    if offer_match:
        start = max(0, offer_match.start() - 30)
        end = min(len(page_text), offer_match.end() + 70)
        offer_text = re.sub(r"\s+", " ", page_text[start:end]).strip(" .,-|:")[:110]
    return {
        "is_dining": is_dining,
        "has_special_offer": bool(offer_text),
        "special_offer_text": offer_text,
        "events": [],
        "sales": [],
    }


def ai_classify(biz: dict[str, Any], page_text: str) -> dict[str, Any]:
    gemini_key = (os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GOOGLE_API_KEY", "")).strip()
    gemini_model = os.environ.get("GEMINI_MODEL", "").strip()
    if not gemini_model or not gemini_model.lower().startswith("gemini-"):
        gemini_model = "gemini-3.8-flash"
    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    prompt = (
        "Classify this local business website text for a community directory.\n"
        f"Business Name: {biz.get('name', '')}\n"
        f"Category: {biz.get('category', '')}\n"
        f"Website Text: {page_text[:4500]}\n\n"
        "Return strict JSON only with keys:\n"
        '{"is_dining": bool, "has_special_offer": bool, "special_offer_text": string, '
        '"events": [{"title": string, "event_start_date": "YYYY-MM-DD"}], '
        '"sales": [{"title": string, "expires_after": "YYYY-MM-DD or empty"}]}\n'
        "Rules: Only include events with explicit upcoming dates. Only include sales for retail/service merchandise or store promotions — NEVER put food, menu, drink, or ice cream specials under sales (put those under special_offer_text with is_dining=true)."
    )
    try:
        if gemini_key:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent",
                timeout=25,
                headers={
                    "x-goog-api-key": gemini_key,
                    "content-type": "application/json",
                },
                json={
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "maxOutputTokens": 2048,
                        "temperature": 0.1,
                        "thinkingConfig": {"thinkingLevel": "LOW"},
                    },
                },
            )
            r.raise_for_status()
            parts = r.json().get("candidates", [{}])[0].get("content", {}).get("parts", [])
            raw = "".join(p.get("text", "") for p in parts if isinstance(p, dict) and not p.get("thought"))
            m = re.search(r"\{.*\}", raw, re.S)
            if m:
                return json.loads(m.group(0))
        elif openai_key:
            r = requests.post(
                "https://api.openai.com/v1/chat/completions",
                timeout=25,
                headers={"Authorization": f"Bearer {openai_key}", "Content-Type": "application/json"},
                json={
                    "model": "gpt-4o-mini",
                    "response_format": {"type": "json_object"},
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            r.raise_for_status()
            return json.loads(r.json()["choices"][0]["message"]["content"])
    except Exception as exc:
        print(f"  [AI fallback] {biz.get('name')}: {exc}")
    return heuristic_classify(biz, page_text)


class SupabaseRest:
    def __init__(self, url: str, service_key: str, send_bearer: bool = True) -> None:
        self.base = url.rstrip("/") + "/rest/v1"
        self.headers = {
            "apikey": service_key,
            "Content-Type": "application/json",
        }
        if send_bearer:
            self.headers["Authorization"] = f"Bearer {service_key}"

    def get(self, path: str, params: dict[str, str] | None = None) -> list[dict[str, Any]]:
        r = requests.get(f"{self.base}/{path}", headers=self.headers, params=params, timeout=20)
        r.raise_for_status()
        return r.json()

    def upsert(self, table: str, payload: dict[str, Any], on_conflict: str) -> None:
        headers = {**self.headers, "Prefer": "resolution=merge-duplicates,return=minimal"}
        r = requests.post(
            f"{self.base}/{table}",
            headers=headers,
            params={"on_conflict": on_conflict},
            json=payload,
            timeout=20,
        )
        r.raise_for_status()

    def patch(self, table: str, filters: dict[str, str], payload: dict[str, Any]) -> None:
        headers = {**self.headers, "Prefer": "return=minimal"}
        r = requests.patch(f"{self.base}/{table}", headers=headers, params=filters, json=payload, timeout=20)
        r.raise_for_status()

    def upsert_vendor_event(self, payload: dict[str, Any]) -> None:
        slug = payload.get("slug")
        existing = []
        if slug:
            existing = self.get("vendor_events", {"select": "id,slug,title", "slug": f"eq.{slug}", "limit": "1"})
            if not existing:
                try:
                    # DB trigger wg_vendor_events_set_slug rewrites slug and moves the script slug into old_slugs
                    existing = self.get("vendor_events", {"select": "id,slug,title", "old_slugs": f"cs.{{{slug}}}", "limit": "1"})
                except Exception:
                    existing = []
        if not existing and payload.get("business_name") and payload.get("category"):
            biz_name = str(payload["business_name"]).strip()
            cat = str(payload["category"]).strip()
            norm_t = re.sub(r"[^a-z0-9]+", "", str(payload.get("title") or "").lower())
            try:
                cands = self.get(
                    "vendor_events",
                    {"select": "id,slug,title,event_start_date,category", "business_name": f"ilike.{biz_name}", "category": f"eq.{cat}", "limit": "25"},
                )
                for c in cands:
                    ct = re.sub(r"[^a-z0-9]+", "", str(c.get("title") or "").lower())
                    if cat == "dining" and (ct == norm_t or ct == re.sub(r"[^a-z0-9]+", "", DEFAULT_DINING_TITLE.lower()) or norm_t == re.sub(r"[^a-z0-9]+", "", DEFAULT_DINING_TITLE.lower())):
                        existing = [c]
                        break
                    if cat != "dining" and ct == norm_t and (not payload.get("event_start_date") or str(c.get("event_start_date") or "")[:10] == str(payload.get("event_start_date") or "")[:10]):
                        existing = [c]
                        break
            except Exception:
                pass
        headers = {**self.headers, "Prefer": "return=minimal"}
        if existing and existing[0].get("id"):
            patch_body = {k: v for k, v in payload.items() if k != "slug"}
            r = requests.patch(
                f"{self.base}/vendor_events",
                headers=headers,
                params={"id": f"eq.{existing[0]['id']}"},
                json=patch_body,
                timeout=20,
            )
        else:
            r = requests.post(f"{self.base}/vendor_events", headers=headers, json=payload, timeout=20)
        if not r.ok:
            print(f"  [WARN] vendor_events save ({slug}): HTTP {r.status_code} {r.text[:200]}")


def resolve_supabase_client(supa_url: str) -> SupabaseRest:
    candidates = []
    for env_name in ("SUPABASE_SERVICE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_KEY"):
        val = os.environ.get(env_name, "").strip()
        if val and val not in [v for _, v in candidates]:
            candidates.append((env_name, val))
    if not candidates:
        print("Missing SUPABASE_SERVICE_KEY / SUPABASE_SERVICE_ROLE_KEY.", file=sys.stderr)
        sys.exit(1)

    last_err = ""
    for env_name, key in candidates:
        for send_bearer in (True, False):
            client = SupabaseRest(supa_url, key, send_bearer=send_bearer)
            r = requests.get(f"{client.base}/directory_listings", headers=client.headers, params={"select": "id", "limit": "1"}, timeout=15)
            if r.status_code == 200:
                print(f"Authenticated via {env_name} (bearer={send_bearer}, prefix={key[:10]}...)")
                return client
            last_err = f"{env_name} (bearer={send_bearer}, prefix={key[:10]}...): HTTP {r.status_code} {r.text[:200]}"
    print(f"Supabase auth failed for all configured keys. Last error: {last_err}", file=sys.stderr)
    sys.exit(1)


def sync_businesses(limit: int = 0, force: bool = False) -> None:
    supa_url = os.environ.get("SUPABASE_URL", "").strip()
    if not supa_url:
        print("Missing SUPABASE_URL.", file=sys.stderr)
        sys.exit(1)

    db = resolve_supabase_client(supa_url)
    listings = db.get(
        "directory_listings",
        {"select": "id,name,category,community,location,link,phone,notes,status", "status": "eq.approved", "order": "name.asc"},
    )
    dir_link_by_name = {
        str(b.get("name") or "").strip().lower(): str(b.get("link") or "").strip()
        for b in listings
        if b.get("name") and re.match(r"^https?://", str(b.get("link") or "").strip(), re.I)
        and not re.search(r"welcome(eg|georgina)\.ca", str(b.get("link") or ""), re.I)
    }
    try:
        ve_rows = db.get("vendor_events", {"select": "id,business_name,link"})
        for vr in ve_rows:
            vlink = str(vr.get("link") or "").strip()
            if not vlink or re.search(r"^https?://(www\.)?welcome(eg|georgina)\.ca(/|$)", vlink, re.I):
                real_link = dir_link_by_name.get(str(vr.get("business_name") or "").strip().lower(), "")
                db.patch("vendor_events", {"id": f"eq.{vr['id']}"}, {"link": real_link or None})
    except Exception as exc:
        print(f"Warning: vendor_events link repair skipped: {exc}")
    has_state_table = True
    try:
        states = {s["directory_listing_id"]: s for s in db.get("business_scrape_state", {"select": "*"})}
    except Exception as exc:
        print(f"Warning: could not read business_scrape_state ({exc}). Continuing without state cache; run 20270123_weekly_business_sync.sql and verify SUPABASE_SERVICE_KEY is a service_role key.")
        states = {}
        has_state_table = False
    now_iso = datetime.now(timezone.utc).isoformat()

    counts = {"new": 0, "same": 0, "updated": 0, "removed": 0, "skipped": 0}
    processed = 0
    for biz in listings:
        url = str(biz.get("link") or "").strip()
        if not re.match(r"^https?://", url, re.I):
            counts["skipped"] += 1
            continue
        host = (urlparse(url).hostname or "").lower()
        if "welcomegeorgina.ca" in host or "welcomeeg.ca" in host:
            counts["skipped"] += 1
            continue
        if limit and processed >= limit:
            break
        processed += 1

        try:
            text = fetch_page_text(url)
        except Exception as exc:
            print(f"[SKIP] {biz.get('name')} ({url}): {exc}")
            counts["skipped"] += 1
            continue

        content_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
        prev = states.get(biz["id"])
        if prev and prev.get("content_hash") == content_hash and not force:
            if has_state_table:
                db.upsert(
                    "business_scrape_state",
                    {"directory_listing_id": biz["id"], "change_status": "same", "last_checked_at": now_iso},
                    "directory_listing_id",
                )
            counts["same"] += 1
            continue

        info = ai_classify(biz, text)
        is_dining = bool(info.get("is_dining"))
        offer_text = str(info.get("special_offer_text") or "").strip()[:140]
        has_offer = bool(info.get("has_special_offer") and offer_text)
        events = info.get("events") if isinstance(info.get("events"), list) else []
        sales = info.get("sales") if isinstance(info.get("sales"), list) else []

        removed_anything = False
        if prev:
            if prev.get("has_special_offer") and not has_offer:
                removed_anything = True
            prev_ev_titles = {str(e.get("title") or "").strip() for e in (prev.get("last_events") or []) if isinstance(e, dict)}
            curr_ev_titles = {str(e.get("title") or "").strip() for e in events if isinstance(e, dict)}
            for gone_title in prev_ev_titles - curr_ev_titles:
                if gone_title:
                    db.patch("vendor_events", {"business_name": f"eq.{biz['name']}", "category": "eq.events", "title": f"eq.{gone_title}"}, {"status": "expired"})
                    removed_anything = True
            prev_sale_titles = {str(s.get("title") or "").strip() for s in (prev.get("last_sales") or []) if isinstance(s, dict)}
            curr_sale_titles = {str(s.get("title") or "").strip() for s in sales if isinstance(s, dict)}
            for gone_sale in prev_sale_titles - curr_sale_titles:
                if gone_sale:
                    db.patch("vendor_events", {"business_name": f"eq.{biz['name']}", "category": "eq.sales", "title": f"eq.{gone_sale}"}, {"status": "expired"})
                    removed_anything = True

        if is_dining:
            dining_slug = f"{slugify(biz['name'])}-dining"
            db.upsert_vendor_event(
                {
                    "slug": dining_slug,
                    "title": offer_text if has_offer else DEFAULT_DINING_TITLE,
                    "business_name": biz["name"],
                    "category": "dining",
                    "community": biz.get("community") or "",
                    "location": biz.get("location") or "",
                    "link": url,
                    "contact_phone": biz.get("phone") or "",
                    "summary": biz.get("notes") or "",
                    "date_type": "ongoing",
                    "status": "approved",
                }
            )

        for ev in events[:5]:
            if not isinstance(ev, dict) or not ev.get("title") or not ev.get("event_start_date"):
                continue
            ev_slug = f"{slugify(biz['name'])}-{slugify(ev['title'])}-{ev['event_start_date']}"[:80]
            db.upsert_vendor_event(
                {
                    "slug": ev_slug,
                    "title": str(ev["title"])[:140],
                    "business_name": biz["name"],
                    "category": "events",
                    "community": biz.get("community") or "",
                    "location": biz.get("location") or "",
                    "link": url,
                    "event_start_date": ev["event_start_date"],
                    "status": "pending",
                }
            )

        for sl in ([] if is_dining else sales[:5]):
            if not isinstance(sl, dict) or not sl.get("title"):
                continue
            sl_slug = f"{slugify(biz['name'])}-{slugify(sl['title'])}"[:80]
            db.upsert_vendor_event(
                {
                    "slug": sl_slug,
                    "title": str(sl["title"])[:140],
                    "business_name": biz["name"],
                    "category": "sales",
                    "community": biz.get("community") or "",
                    "location": biz.get("location") or "",
                    "link": url,
                    "expires_after": sl.get("expires_after") or None,
                    "status": "pending",
                }
            )

        status_label = "removed" if removed_anything else ("updated" if prev else "new")
        counts[status_label] += 1
        if has_state_table:
            db.upsert(
                "business_scrape_state",
                {
                    "directory_listing_id": biz["id"],
                    "source_url": url,
                    "content_hash": content_hash,
                    "classification": "dining" if is_dining else "other",
                    "has_special_offer": has_offer,
                    "last_offer_text": offer_text or None,
                    "last_events": events,
                    "last_sales": sales,
                    "change_status": status_label,
                    "last_checked_at": now_iso,
                    "last_changed_at": now_iso,
                },
                "directory_listing_id",
            )
        time.sleep(0.4)

    print(f"Weekly business sync complete: {counts}")


if __name__ == "__main__":
    lim = int(os.environ.get("SYNC_LIMIT", "0") or "0")
    frc = os.environ.get("SYNC_FORCE", "false").lower() == "true"
    sync_businesses(limit=lim, force=frc)
