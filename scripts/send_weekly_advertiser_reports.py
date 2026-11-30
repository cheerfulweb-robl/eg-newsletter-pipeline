"""Send weekly (Tuesday-to-Monday) or monthly advertiser performance emails via Brevo.

Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and BREVO_API_KEY from env,
loads site.config.json for site branding/domain, calls wg_weekly_advertiser_rollup,
and sends each subscribed recipient their Impressions, Views, and Clicks summary
with a one-click unsubscribe link.

Usage:
    python scripts/send_weekly_advertiser_reports.py --cadence weekly
    python scripts/send_weekly_advertiser_reports.py --cadence monthly --dry-run
"""
import argparse
from datetime import date, datetime, timedelta
import html
import json
import os
from pathlib import Path
import sys
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

TORONTO = ZoneInfo("America/Toronto")
ROOT = Path(__file__).resolve().parent.parent


def load_site_config() -> dict:
    cfg_path = ROOT / "site.config.json"
    if cfg_path.exists():
        return json.loads(cfg_path.read_text(encoding="utf-8"))
    return {"siteName": "Welcome East Gwillimbury", "domain": "welcomeeg.ca", "contactEmail": "contact@welcomeeg.ca"}


def tue_to_mon_window(today_toronto: date) -> tuple[date, date]:
    """Return the most recently completed Tuesday..Monday week."""
    # weekday(): Monday=0, Tuesday=1, ..., Sunday=6
    days_since_monday = (today_toronto.weekday() - 0) % 7
    if days_since_monday == 0:
        # If run on Monday itself, use the prior completed week ending 7 days ago
        week_end = today_toronto - timedelta(days=7)
    else:
        week_end = today_toronto - timedelta(days=days_since_monday)
    week_start = week_end - timedelta(days=6)
    return week_start, week_end


def previous_month_window(today_toronto: date) -> tuple[date, date]:
    first_this = today_toronto.replace(day=1)
    month_end = first_this - timedelta(days=1)
    month_start = month_end.replace(day=1)
    return month_start, month_end


def sb_rpc(sb_url: str, svc_key: str, fn: str, payload: dict):
    req = urllib.request.Request(
        f"{sb_url.rstrip('/')}/rest/v1/rpc/{fn}",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "apikey": svc_key,
            "Authorization": f"Bearer {svc_key}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = resp.read().decode("utf-8")
        return json.loads(body) if body else []


def sb_mark_sent(sb_url: str, svc_key: str, email: str, cadence: str, week_end: date):
    patch = (
        {"last_sent_month": week_end.strftime("%Y-%m")}
        if cadence == "monthly"
        else {"last_sent_week_end": week_end.isoformat()}
    )
    req = urllib.request.Request(
        f"{sb_url.rstrip('/')}/rest/v1/advertiser_report_prefs?email=eq.{urllib.parse.quote(email)}",
        data=json.dumps(patch).encode("utf-8"),
        method="PATCH",
        headers={
            "apikey": svc_key,
            "Authorization": f"Bearer {svc_key}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
    )
    with urllib.request.urlopen(req, timeout=15):
        pass


def send_brevo(api_key: str, sender_name: str, sender_email: str, to_email: str, subject: str, html_body: str):
    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": html_body,
    }
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "api-key": api_key,
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        if resp.status >= 300:
            raise RuntimeError(f"Brevo HTTP {resp.status}")


def render_email(site_name: str, domain: str, row: dict, start_d: date, end_d: date, cadence: str) -> tuple[str, str]:
    biz = html.escape(str(row.get("business_name") or site_name))
    imp = int(row.get("impressions") or 0)
    views = int(row.get("views") or 0)
    clicks = int(row.get("clicks") or 0)
    tok = str(row.get("unsubscribe_token") or "")
    period_label = (
        f"{start_d.strftime('%B %Y')}"
        if cadence == "monthly"
        else f"Tue {start_d.strftime('%b %d')} – Mon {end_d.strftime('%b %d, %Y')}"
    )
    cadence_title = "Monthly" if cadence == "monthly" else "Weekly (Tue–Mon)"
    subject = f"{site_name} {cadence_title} Performance Report: {biz} ({period_label})"
    portal_url = f"https://{domain}/business/"
    unsub_url = f"https://{domain}/news/unsubscribe.html?type=advertiser&cadence={cadence}&token={urllib.parse.quote(tok)}"
    unsub_all_url = f"https://{domain}/news/unsubscribe.html?type=advertiser&cadence=both&token={urllib.parse.quote(tok)}"

    logo_url = (
        f"https://{domain}/welcomeeg.ca-TRANS350x70-1.svg"
        if "welcomeeg.ca" in domain.lower()
        else f"https://{domain}/welcomegeorgina-TRANS350x70-1.svg"
    )
    body = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;background:#f8fafc;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
        <div style="background:#ffffff;padding:0 0 16px 0;margin-bottom:16px;border-bottom:1px solid #e2e8f0;text-align:center;">
          <a href="https://{html.escape(domain)}/" style="text-decoration:none;display:inline-block;">
            <img src="{html.escape(logo_url)}" alt="{html.escape(site_name)}" style="max-width:260px;height:auto;border:0;display:block;margin:0 auto;" />
          </a>
        </div>
        <p style="margin:0 0 6px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#0b3b5c;">{html.escape(site_name)} &bull; {cadence_title} Report</p>
        <h1 style="margin:0 0 8px;font-size:22px;color:#0f172a;">{biz}</h1>
        <p style="margin:0 0 20px;font-size:14px;color:#475569;">Performance summary for <strong>{html.escape(period_label)}</strong></p>
        <table style="width:100%;border-collapse:separate;border-spacing:10px 0;margin:0 -10px 22px;">
          <tr>
            <td style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:14px;text-align:center;width:33%;">
              <div style="font-size:26px;font-weight:900;color:#00008b;">{imp:,}</div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#475569;">Impressions</div>
            </td>
            <td style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;text-align:center;width:33%;">
              <div style="font-size:26px;font-weight:900;color:#166534;">{views:,}</div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#475569;">Page Views</div>
            </td>
            <td style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:14px;text-align:center;width:33%;">
              <div style="font-size:26px;font-weight:900;color:#c2410c;">{clicks:,}</div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#475569;">Clicks</div>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 18px;font-size:14px;color:#334155;">View daily charts, monthly archives, and manage your email preferences anytime in your Business Portal (subject to account verification):</p>
        {"<p style='margin:0 0 18px;padding:12px 14px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;font-size:13px;color:#92400e;'><strong>Want more local impressions?</strong> Add a Quick Search or Photo Gallery spot from $7/week at <a href='https://" + html.escape(domain) + "/advertise' style='color:#00008b;font-weight:800;'>" + html.escape(domain) + "/advertise</a>.</p>" if imp == 0 else ""}
        <p style="margin:0 0 22px;">
          <a href="{portal_url}" style="display:inline-block;padding:12px 22px;border-radius:9999px;background:#00008b;color:#ffffff;font-weight:800;font-size:14px;text-decoration:none;">Open Business Stats Portal &rarr;</a>
        </p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">
        <p style="margin:0;font-size:12px;color:#64748b;line-height:1.6;">
          You are receiving this {cadence} report because your business or listing is active on {html.escape(site_name)}.<br>
          <a href="{unsub_url}" style="color:#00008b;">Unsubscribe from {cadence} reports</a> &middot;
          <a href="{unsub_all_url}" style="color:#64748b;">Unsubscribe from all performance emails</a>
        </p>
      </div>
    </div>
    """
    return subject, body


def render_press_email(site_name: str, domain: str, row: dict, start_d: date, end_d: date, cadence: str) -> tuple[str, str]:
    title = html.escape(str(row.get("title") or "Press Release"))
    biz = html.escape(str(row.get("business_name") or ""))
    slug = urllib.parse.quote(str(row.get("slug") or ""))
    views = int(row.get("views") or 0)
    clicks = int(row.get("clicks") or 0)
    period_label = f"{start_d:%b %d, %Y}" if cadence == "daily" else (f"{start_d:%b %d} – {end_d:%b %d, %Y}" if cadence == "weekly" else f"{start_d:%B %Y}")
    cadence_title = cadence.title()
    article_url = f"https://{domain}/press/{slug}" if slug else f"https://{domain}/press"
    subject = f"{site_name}: {cadence_title} Press Release Report ({period_label}) — {row.get('title') or 'Pressroom'}"
    logo_url = (
        f"https://{domain}/welcomeeg.ca-TRANS350x70-1.svg"
        if "welcomeeg.ca" in domain.lower()
        else f"https://{domain}/welcomegeorgina-TRANS350x70-1.svg"
    )
    body = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;background:#f8fafc;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
        <div style="background:#ffffff;padding:0 0 16px 0;margin-bottom:16px;border-bottom:1px solid #e2e8f0;text-align:center;">
          <a href="https://{html.escape(domain)}/" style="text-decoration:none;display:inline-block;">
            <img src="{html.escape(logo_url)}" alt="{html.escape(site_name)}" style="max-width:260px;height:auto;border:0;display:block;margin:0 auto;" />
          </a>
        </div>
        <p style="margin:0 0 6px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#0b3b5c;">{html.escape(site_name)} &bull; {cadence_title} Press Release Report</p>
        <h1 style="margin:0 0 6px;font-size:20px;color:#0f172a;">{title}</h1>
        <p style="margin:0 0 18px;font-size:14px;color:#475569;">{biz} &bull; <strong>{html.escape(period_label)}</strong></p>
        <table style="width:100%;border-collapse:separate;border-spacing:10px 0;margin:0 -10px 22px;">
          <tr>
            <td style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;text-align:center;width:50%;">
              <div style="font-size:26px;font-weight:900;color:#166534;">{views:,}</div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#475569;">Article Views</div>
            </td>
            <td style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:14px;text-align:center;width:50%;">
              <div style="font-size:26px;font-weight:900;color:#c2410c;">{clicks:,}</div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#475569;">Outbound Clicks</div>
            </td>
          </tr>
        </table>
        <p style="margin:0;"><a href="{article_url}" style="display:inline-block;padding:12px 22px;border-radius:9999px;background:#00008b;color:#ffffff;font-weight:800;font-size:14px;text-decoration:none;">View Published Press Release &rarr;</a></p>
      </div>
    </div>
    """
    return subject, body


def main() -> int:
    import urllib.parse

    parser = argparse.ArgumentParser()
    parser.add_argument("--cadence", choices=["daily", "weekly", "monthly"], default="weekly")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--test-recipient", default="")
    args = parser.parse_args()

    sb_url = os.environ.get("SUPABASE_URL", "").strip()
    svc_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    brevo_key = os.environ.get("BREVO_API_KEY", "").strip()
    if not sb_url or not svc_key:
        print("ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.", file=sys.stderr)
        return 1
    if not args.dry_run and not brevo_key:
        print("ERROR: BREVO_API_KEY is required unless --dry-run is set.", file=sys.stderr)
        return 1

    cfg = load_site_config()
    site_name = cfg.get("siteName", "Welcome East Gwillimbury")
    domain = cfg.get("domain", "welcomeeg.ca")
    sender_email = cfg.get("contactEmail", f"contact@{domain}")

    today_tor = datetime.now(TORONTO).date()
    if args.cadence == "daily":
        start_d = end_d = today_tor - timedelta(days=2)
    elif args.cadence == "monthly":
        start_d, end_d = previous_month_window(today_tor)
    else:
        start_d, end_d = tue_to_mon_window(today_tor)

    sent = 0
    if args.cadence in ("weekly", "monthly"):
        rows = sb_rpc(
            sb_url,
            svc_key,
            "wg_weekly_advertiser_rollup",
            {"p_week_start": start_d.isoformat(), "p_week_end": end_d.isoformat(), "p_cadence": args.cadence},
        ) or []
        print(f"{args.cadence.title()} rollup {start_d}..{end_d}: {len(rows)} subscribed recipients")

        for row in rows:
            raw_email = str(row.get("email") or "").strip()
            if raw_email.lower().startswith("crawler@"):
                continue
            to_email = args.test_recipient.strip() or raw_email
            if not to_email or to_email.lower().startswith("crawler@"):
                continue
            subject, html_body = render_email(site_name, domain, row, start_d, end_d, args.cadence)
            if args.dry_run:
                print(f"[DRY-RUN] -> {to_email}: {subject} (imp={row.get('impressions')}, views={row.get('views')}, clicks={row.get('clicks')})")
            else:
                send_brevo(brevo_key, site_name, sender_email, to_email, subject, html_body)
                if not args.test_recipient:
                    sb_mark_sent(sb_url, svc_key, str(row.get("email")), args.cadence, end_d)
            sent += 1
            if args.test_recipient:
                break

    pr_rows = sb_rpc(
        sb_url,
        svc_key,
        "wg_press_release_report_rollup",
        {"p_start_date": start_d.isoformat(), "p_end_date": end_d.isoformat(), "p_cadence": args.cadence},
    ) or []
    print(f"{args.cadence.title()} press release rollup {start_d}..{end_d}: {len(pr_rows)} opted-in articles")
    for pr in pr_rows:
        raw_email = str(pr.get("email") or "").strip()
        if raw_email.lower().startswith("crawler@"):
            continue
        to_email = args.test_recipient.strip() or raw_email
        if not to_email or to_email.lower().startswith("crawler@"):
            continue
        subject, html_body = render_press_email(site_name, domain, pr, start_d, end_d, args.cadence)
        if args.dry_run:
            print(f"[DRY-RUN PRESS] -> {to_email}: {subject} (views={pr.get('views')}, clicks={pr.get('clicks')})")
        else:
            send_brevo(brevo_key, site_name, sender_email, to_email, subject, html_body)
        sent += 1
        if args.test_recipient:
            break

    print(f"Done. Processed {sent} {args.cadence} report(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
