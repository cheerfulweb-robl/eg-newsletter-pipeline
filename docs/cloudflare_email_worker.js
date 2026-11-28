// Cloudflare Email Routing Worker (free tier) for flyers@welcomeeg.ca / flyers@welcomegeorgina.ca
// Holds attached images/PDFs in private Supabase Storage (`extraction-inbox`) with status = 'pending_preview'.
// NO OCR or AI runs until an admin reviews the image in /staff/admin-approvals.html and clicks "Read with AI".
//
// Bindings required in Cloudflare Worker Settings -> Variables and Secrets:
//   SUPABASE_URL              e.g. https://cyxomkhydsmttefanalx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY (secret)

import PostalMime from "postal-mime";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export default {
  async email(message, env) {
    const parser = new PostalMime();
    const email = await parser.parse(message.raw);
    const attachments = (email.attachments || []).filter((a) => ALLOWED_MIME.has(String(a.mimeType || "").toLowerCase()));
    if (!attachments.length) return;

    const sbUrl = String(env.SUPABASE_URL || "").replace(/\/$/, "");
    const svcKey = String(env.SUPABASE_SERVICE_ROLE_KEY || "");

    for (const att of attachments.slice(0, 5)) {
      const ext = att.mimeType === "application/pdf" ? "pdf" : att.mimeType.split("/")[1] || "jpg";
      const path = `email/${crypto.randomUUID()}.${ext}`;
      const up = await fetch(`${sbUrl}/storage/v1/object/extraction-inbox/${path}`, {
        method: "POST",
        headers: { apikey: svcKey, Authorization: `Bearer ${svcKey}`, "Content-Type": att.mimeType },
        body: att.content,
      });
      if (!up.ok) continue;

      await fetch(`${sbUrl}/rest/v1/extraction_inbox`, {
        method: "POST",
        headers: {
          apikey: svcKey,
          Authorization: `Bearer ${svcKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source_type: "email",
          sender_email: String(message.from || "").slice(0, 200),
          subject: String(email.subject || "").slice(0, 200),
          target_kind: "menu",
          storage_path: path,
          mime_type: att.mimeType,
          status: "pending_preview",
        }),
      });
    }
  },
};
