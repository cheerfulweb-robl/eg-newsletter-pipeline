"""Poll ServeByte IMAP inbox (submission@...) for menu/event/sale images & PDFs.

Uploads valid attachments (JPG, PNG, WebP, PDF <= 5 MB) to Supabase Storage
bucket `extraction-inbox` and inserts `pending_preview` rows into
`public.extraction_inbox` for review/OCR on /staff/snap-read.html.

Required environment variables:
  SUPABASE_URL
  SUPABASE_SERVICE_KEY
  SUBMISSION_IMAP_USER      (e.g. submission@welcomeeg.ca)
  SUBMISSION_IMAP_PASSWORD
Optional:
  SUBMISSION_IMAP_HOST      (falls back to SMTP_HOST)
  SUBMISSION_IMAP_PORT      (default 993)
"""
from __future__ import annotations

import email
from email.header import decode_header
from email.utils import parseaddr
import html
import imaplib
import json
import os
from pathlib import Path
import re
import sys
import uuid
import urllib.error
import urllib.parse
import urllib.request

ALLOWED_MIME = {
    "image/webp": "webp",
    "image/jpeg": "jpg",
    "image/png": "png",
    "application/pdf": "pdf",
}
MAX_BYTES = 5 * 1024 * 1024  # 5 MB (matches extraction-inbox bucket limit)


def decode_mime_header(val: str | None) -> str:
    if not val:
        return ""
    parts = []
    for chunk, enc in decode_header(val):
        if isinstance(chunk, bytes):
            parts.append(chunk.decode(enc or "utf-8", errors="replace"))
        else:
            parts.append(chunk)
    return "".join(parts).strip()


def normalize_mime(content_type: str | None, filename: str | None) -> str:
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct == "image/jpg":
        ct = "image/jpeg"
    if ct in ALLOWED_MIME:
        return ct
    fn = (filename or "").lower()
    if fn.endswith(".webp"):
        return "image/webp"
    if fn.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    if fn.endswith(".png"):
        return "image/png"
    if fn.endswith(".pdf"):
        return "application/pdf"
    return ""


def guess_target_kind(subject: str, body_text: str) -> str:
    text = f"{subject} {body_text}".lower()
    if any(k in text for k in ("menu", "price list", "breakfast", "lunch", "dinner")):
        return "menu"
    if any(k in text for k in ("sale", "discount", "clearance", "deal", "promo")):
        return "sale"
    if any(k in text for k in ("dining", "special", "brunch", "buffet")):
        return "dining"
    if any(k in text for k in ("event", "festival", "concert", "market", "workshop")):
        return "event"
    return "menu"


def extract_body_snippet(msg: email.message.Message) -> str:
    for part in msg.walk():
        if part.get_content_maintype() == "multipart":
            continue
        disp = (part.get("Content-Disposition") or "").lower()
        if "attachment" in disp:
            continue
        if part.get_content_type() == "text/plain":
            payload = part.get_payload(decode=True)
            if payload:
                charset = part.get_content_charset() or "utf-8"
                text = payload.decode(charset, errors="replace")
                clean = re.sub(r"\s+", " ", text).strip()
                if clean:
                    return clean[:500]
    return ""


def sb_request(url: str, key: str, method: str, data: bytes | None, headers: dict[str, str]) -> bytes:
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            **headers,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read()
    except urllib.error.HTTPError as err:
        body = ""
        try:
            body = err.read().decode("utf-8", errors="replace")
        except Exception:
            pass
        print(f"HTTP {err.code} on {method} {url}: {body}")
        raise


def notify_admin_inbox(items: list[dict[str, str]]) -> None:
    brevo_key = (os.environ.get("BREVO_API_KEY") or "").strip()
    admin_to = (os.environ.get("ADMIN_ALERT_EMAIL") or "").strip()
    if not brevo_key or not admin_to:
        print("NOTE: BREVO_API_KEY or ADMIN_ALERT_EMAIL not set; skipping admin email alert.")
        return

    site_name = "Welcome EG"
    domain = "welcomeeg.ca"
    sender_email = "noreply@welcomeeg.ca"
    cfg_path = Path(__file__).resolve().parent.parent / "site.config.json"
    if cfg_path.exists():
        try:
            cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
            site_name = cfg.get("siteName") or site_name
            domain = cfg.get("domain") or domain
            sender_email = cfg.get("contactEmail") or f"noreply@{domain}"
        except Exception:
            pass

    snap_url = f"https://{domain}/staff/snap-read.html"
    rows_html = "".join(
        f"<li><strong>{html.escape(it['subject'])}</strong> from {html.escape(it['sender'])} "
        f"({html.escape(it['target_kind'])})</li>"
        for it in items[:10]
    )
    logo_url = (
        f"https://{domain}/welcomeeg.ca-TRANS350x70-1.svg"
        if "welcomeeg.ca" in domain.lower()
        else f"https://{domain}/welcomegeorgina-TRANS350x70-1.svg"
    )
    payload = {
        "sender": {"name": site_name, "email": sender_email},
        "to": [{"email": e.strip()} for e in admin_to.split(",") if e.strip()],
        "subject": f"[{site_name}] {len(items)} new Snap & Read submission(s) ready for review",
        "htmlContent": (
            f"<div style='font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;'>"
            f"<div style='background:#ffffff;padding:0 0 16px 0;margin-bottom:16px;border-bottom:1px solid #e2e8f0;text-align:center;'>"
            f"<a href='https://{html.escape(domain)}/' style='text-decoration:none;display:inline-block;'>"
            f"<img src='{html.escape(logo_url)}' alt='{html.escape(site_name)}' style='max-width:260px;height:auto;border:0;display:block;margin:0 auto;' />"
            f"</a></div>"
            f"<h2 style='margin:0 0 10px;color:#0b3b5c;'>New Snap &amp; Read Email Submission(s)</h2>"
            f"<p>{len(items)} attachment(s) were queued into <strong>Extraction Inbox</strong>:</p>"
            f"<ul>{rows_html}</ul>"
            f"<p style='margin-top:18px;'><a href='{snap_url}' style='display:inline-block;padding:12px 20px;"
            f"background:#00008b;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;'>"
            f"Open Snap &amp; Read Inbox &rarr;</a></p></div>"
        ),
    }
    try:
        req = urllib.request.Request(
            "https://api.brevo.com/v3/smtp/email",
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={"api-key": brevo_key, "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            print(f"Sent admin alert to {admin_to} (HTTP {resp.status}).")
    except Exception as exc:
        print(f"WARN: Failed to send admin alert via Brevo: {exc}")


def main() -> int:
    sb_url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    sb_key = os.environ.get("SUPABASE_SERVICE_KEY") or ""
    imap_host = (os.environ.get("SUBMISSION_IMAP_HOST") or os.environ.get("SMTP_HOST") or "").strip()
    imap_port = int(os.environ.get("SUBMISSION_IMAP_PORT") or "993")
    imap_user = (os.environ.get("SUBMISSION_IMAP_USER") or "").strip()
    imap_pass = os.environ.get("SUBMISSION_IMAP_PASSWORD") or ""

    if not sb_url or not sb_key:
        print("STOP: Missing SUPABASE_URL or SUPABASE_SERVICE_KEY")
        return 1
    if not imap_host or not imap_user or not imap_pass:
        print("STOP: SUBMISSION_IMAP_HOST (or SMTP_HOST), SUBMISSION_IMAP_USER, and SUBMISSION_IMAP_PASSWORD must be configured in GitHub Secrets.")
        return 1

    mail = imaplib.IMAP4_SSL(imap_host, imap_port)
    try:
        mail.login(imap_user, imap_pass)
        mail.select("INBOX")
        status, data = mail.search(None, "UNSEEN")
        if status != "OK":
            print("IMAP search failed:", status)
            return 1
        msg_ids = (data[0] or b"").split()
        print(f"Found {len(msg_ids)} unread email(s) in {imap_user}.")

        processed = 0
        queued_items = []
        for mid in msg_ids:
            st, msg_data = mail.fetch(mid, "(RFC822)")
            if st != "OK" or not msg_data or not msg_data[0]:
                continue
            raw_bytes = msg_data[0][1]
            msg = email.message_from_bytes(raw_bytes)
            sender = parseaddr(decode_mime_header(msg.get("From")))[1] or "unknown"
            subject = decode_mime_header(msg.get("Subject")) or "Emailed Submission"
            body_snippet = extract_body_snippet(msg)
            target_kind = guess_target_kind(subject, body_snippet)

            saved_any = False
            for part in msg.walk():
                if part.get_content_maintype() == "multipart":
                    continue
                filename = decode_mime_header(part.get_filename())
                mime = normalize_mime(part.get_content_type(), filename)
                if not mime:
                    continue
                payload = part.get_payload(decode=True)
                if not payload or len(payload) > MAX_BYTES:
                    print(f"Skipping attachment {filename or mime}: empty or >5 MB")
                    continue

                ext = ALLOWED_MIME[mime]
                storage_path = f"email/{uuid.uuid4()}.{ext}"
                upload_url = f"{sb_url}/storage/v1/object/extraction-inbox/{urllib.parse.quote(storage_path)}"
                sb_request(
                    upload_url,
                    sb_key,
                    "POST",
                    payload,
                    {"Content-Type": mime, "x-upsert": "true"},
                )

                row = {
                    "source_type": "email",
                    "sender_email": sender[:200],
                    "subject": subject[:200],
                    "target_kind": target_kind,
                    "storage_path": storage_path,
                    "mime_type": mime,
                    "status": "pending_preview",
                    "admin_notes": body_snippet or None,
                }
                sb_request(
                    f"{sb_url}/rest/v1/extraction_inbox",
                    sb_key,
                    "POST",
                    json.dumps(row).encode("utf-8"),
                    {"Content-Type": "application/json", "Prefer": "return=minimal"},
                )
                saved_any = True
                processed += 1
                queued_items.append({"sender": sender, "subject": subject, "target_kind": target_kind})
                print(f"Queued {storage_path} from {sender} ({subject})")

            if saved_any:
                mail.store(mid, "+FLAGS", "\\Seen")

        print(f"Done. Queued {processed} attachment(s) into extraction_inbox.")
        if queued_items:
            notify_admin_inbox(queued_items)
        return 0
    finally:
        try:
            mail.logout()
        except Exception:
            pass


if __name__ == "__main__":
    sys.exit(main())
