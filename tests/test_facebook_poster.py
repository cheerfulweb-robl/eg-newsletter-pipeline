from datetime import date, datetime, timedelta, timezone

from src.facebook_poster import (
    resolve_slot,
    select_afternoon_candidate,
    select_event_candidate,
    select_midday_candidate,
    with_utm,
)


def test_events_must_be_at_least_tomorrow():
    today = date(2026, 11, 23)
    now_utc = datetime(2026, 11, 23, 13, 30, tzinfo=timezone.utc)
    rows = [
        {
            "id": "ev-yesterday",
            "slug": "yesterday-ev",
            "title": "Yesterday Event",
            "status": "approved",
            "category": "community_events",
            "event_start_date": "2026-11-22",
            "expires_after": "2026-11-22",
        },
        {
            "id": "ev-today",
            "slug": "today-ev",
            "title": "Same Day Event",
            "status": "approved",
            "category": "community_events",
            "event_start_date": "2026-11-23",
            "expires_after": "2026-11-23",
        },
        {
            "id": "ev-expired-flag",
            "slug": "expired-flag",
            "title": "Expired Flag Event",
            "status": "approved",
            "category": "community_events",
            "event_start_date": "2026-11-25",
            "expires_after": "2026-11-23",
        },
        {
            "id": "ev-tomorrow",
            "slug": "tomorrow-ev",
            "title": "Tomorrow Community Market",
            "status": "approved",
            "category": "community_events",
            "event_start_date": "2026-11-24",
            "expires_after": "2026-11-24",
            "location": "Keswick, ON",
        },
    ]

    cand = select_event_candidate(rows, {}, today, now_utc)
    assert cand is not None
    assert cand.source_id == "ev-tomorrow"
    assert "https://welcomeeg.ca/events/tomorrow-ev" in cand.target_url
    assert "utm_source=facebook" in cand.target_url


def test_events_skip_already_posted():
    today = date(2026, 11, 23)
    now_utc = datetime(2026, 11, 23, 13, 30, tzinfo=timezone.utc)
    rows = [
        {
            "id": "ev-tomorrow",
            "slug": "tomorrow-ev",
            "title": "Tomorrow Event",
            "status": "approved",
            "category": "community_events",
            "event_start_date": "2026-11-24",
            "expires_after": "2026-11-24",
        }
    ]
    last_map = {("vendor_events", "ev-tomorrow"): now_utc - timedelta(days=2)}
    assert select_event_candidate(rows, last_map, today, now_utc) is None


def test_midday_skips_expired_and_respects_cooldown():
    today = date(2026, 11, 23)
    now_utc = datetime(2026, 11, 23, 17, 30, tzinfo=timezone.utc)
    vendor_rows = [
        {
            "id": "sale-expired",
            "slug": "old-sale",
            "title": "Old Sale",
            "status": "approved",
            "category": "retail_sale",
            "expires_after": "2026-11-22",
        }
    ]
    partner_rows = [
        {
            "id": "p-recent",
            "business_name": "Recent Bakery",
            "offer_details": "10% off",
            "status": "Approved",
        }
    ]
    dir_rows = [
        {
            "id": "d-fresh",
            "slug": "lake-cafe",
            "name": "Lake Cafe",
            "category": "Cafe",
            "status": "approved",
        }
    ]
    last_map = {("partners", "p-recent"): now_utc - timedelta(days=5)}

    cand = select_midday_candidate(vendor_rows, partner_rows, dir_rows, last_map, today, now_utc)
    assert cand is not None
    assert cand.source_table == "directory_listings"
    assert cand.source_id == "d-fresh"
    assert "https://welcomeeg.ca/businesses/lake-cafe" in cand.target_url


def test_afternoon_press_and_site_env_override(monkeypatch):
    monkeypatch.setenv("SITE_NAME", "Welcome EG")
    monkeypatch.setenv("SITE_DOMAIN", "https://welcomeeg.ca")
    today = date(2026, 11, 23)
    now_utc = datetime(2026, 11, 23, 21, 30, tzinfo=timezone.utc)

    press_rows = [
        {
            "id": "art-1",
            "slug": "new-trail-opens",
            "title": "New Trail Opens in East Gwillimbury",
            "summary": "A new multi-use trail is now open.",
            "status": "published",
        }
    ]
    cand = select_afternoon_candidate(press_rows, [], {}, today, now_utc)
    assert cand is not None
    assert cand.target_url.startswith("https://welcomeeg.ca/press/new-trail-opens?")
    assert "Welcome EG" in cand.caption


def test_afternoon_allows_vendor_press_releases_and_excludes_news():
    today = date(2026, 11, 23)
    now_utc = datetime(2026, 11, 23, 21, 30, tzinfo=timezone.utc)
    vendor_rows = [
        {
            "id": "news-1",
            "slug": "council-update",
            "title": "Council Update",
            "category": "municipal_news",
            "status": "approved",
        },
        {
            "id": "pr-1",
            "slug": "bakery-grand-opening",
            "title": "Lakeview Bakery Grand Opening",
            "business_name": "Lakeview Bakery",
            "category": "press_release",
            "status": "approved",
            "summary": "Official ribbon cutting and tasting event.",
        },
    ]
    cand = select_afternoon_candidate([], vendor_rows, {}, today, now_utc)
    assert cand is not None
    assert cand.source_table == "vendor_events"
    assert cand.source_id == "pr-1"
    assert "Press Release: Lakeview Bakery Grand Opening" in cand.caption

    # Morning event slot must skip press_release rows (press releases belong to the afternoon/press slot, not calendar events)
    vendor_rows_tomorrow = [
        {
            "id": "pr-tomorrow",
            "slug": "bakery-grand-opening",
            "title": "Lakeview Bakery Grand Opening",
            "category": "press_release",
            "status": "approved",
            "event_start_date": "2026-11-24",
            "expires_after": "2026-11-24",
        }
    ]
    assert select_event_candidate(vendor_rows_tomorrow, {}, today, now_utc) is None


def test_resolve_slot_and_utm():
    assert resolve_slot("auto", datetime(2026, 11, 23, 8, 30)) == "morning"
    assert resolve_slot("auto", datetime(2026, 11, 23, 12, 30)) == "midday"
    assert resolve_slot("auto", datetime(2026, 11, 23, 16, 30)) == "afternoon"
    url = with_utm("https://welcomeeg.ca/offers", "midday")
    assert url == "https://welcomeeg.ca/offers?utm_source=facebook&utm_medium=social&utm_campaign=auto_midday"


def test_facebook_post_url_formats_page_posts_and_excludes_news():
    from src.facebook_poster import facebook_post_url
    assert facebook_post_url("773026062562633_122144157477012026") == "https://www.facebook.com/773026062562633/posts/122144157477012026"
    assert facebook_post_url("773026062562633_123", permalink_url="https://www.facebook.com/permalink.php?story_fbid=123&id=773026062562633") == "https://www.facebook.com/permalink.php?story_fbid=123&id=773026062562633"

    today = date(2026, 11, 23)
    now_utc = datetime(2026, 11, 23, 21, 30, tzinfo=timezone.utc)
    news_only = [{"id": "n-1", "title": "Road Work", "category": "local_news", "status": "approved"}]
    cand = select_afternoon_candidate([], news_only, {}, today, now_utc)
    assert cand is not None
    assert cand.source_table == "evergreen_cta"


def test_recent_post_guard_uses_25_minute_window_and_6x_slots():
    from src.facebook_poster import _recent_post_exists

    now_utc = datetime(2026, 11, 25, 16, 0, tzinfo=timezone.utc)
    recent_log = [{"posted_at": (now_utc - timedelta(minutes=15)).isoformat()}]
    older_log = [{"posted_at": (now_utc - timedelta(minutes=30)).isoformat()}]
    assert _recent_post_exists(recent_log, now_utc) is True
    assert _recent_post_exists(older_log, now_utc) is False

    # All 6 scheduled Toronto hours map cleanly to morning/midday/afternoon
    assert [resolve_slot("auto", datetime(2026, 11, 25, h, 17)) for h in (8, 10, 13, 15, 18, 20)] == [
        "morning", "midday", "morning", "afternoon", "midday", "afternoon"
    ]


def test_scheduled_spotlight_auto_fb_toggle():
    from src.facebook_poster import select_scheduled_spotlight_candidate

    now_utc = datetime(2026, 11, 29, 15, 0, tzinfo=timezone.utc)
    vendor_rows = [
        {
            "id": "v-biz-1",
            "slug": "spotlight-twisted-fork",
            "title": "Twisted Fork Restaurant & Bar",
            "business_name": "Twisted Fork Restaurant & Bar",
            "category": "business_spotlight",
            "status": "approved",
            "location": "Mount Albert, ON",
            "summary": "Local family dining and desserts.",
        }
    ]
    sched_off = [
        {
            "id": "s-1",
            "listing_id": "v-biz-1",
            "starts_at": (now_utc - timedelta(hours=2)).isoformat(),
            "ends_at": (now_utc + timedelta(hours=10)).isoformat(),
            "priority": 0,
            "active": True,
            "notes": "Paid invoice #101",
        }
    ]
    assert select_scheduled_spotlight_candidate(sched_off, vendor_rows, {}, now_utc) is None

    sched_on = [
        {
            "id": "s-1",
            "listing_id": "v-biz-1",
            "starts_at": (now_utc - timedelta(hours=2)).isoformat(),
            "ends_at": (now_utc + timedelta(hours=10)).isoformat(),
            "priority": 0,
            "active": True,
            "notes": "[AUTO_FB] Paid invoice #101",
        }
    ]
    cand = select_scheduled_spotlight_candidate(sched_on, vendor_rows, {}, now_utc)
    assert cand is not None
    assert cand.source_table == "spotlight_schedule"
    assert cand.source_id == "s-1"
    assert "/businesses/twisted-fork" in cand.target_url
    assert "Featured Community Spotlight" in cand.caption

    # Once posted in facebook_post_log, it does not repost
    last_map = {("spotlight_schedule", "s-1"): now_utc - timedelta(hours=1)}
    assert select_scheduled_spotlight_candidate(sched_on, vendor_rows, last_map, now_utc) is None
