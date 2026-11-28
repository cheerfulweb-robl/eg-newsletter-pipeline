/**
 * Cloudflare Email Worker: Flyers & Menu Extraction Inbox
 *
 * Receives emails sent to:
 *   - upload@flyers.welcomeeg.ca        -> EG Supabase (cyxomkhydsmttefanalx)
 *   - upload@flyers.welcomegeorgina.ca  -> WG Supabase (dtyyptbqbwvwxvtexenr)
 *
 * Extracts image (WebP/JPG/PNG) & PDF attachments (<= 5 MB), uploads them to the
 * private `extraction-inbox` Storage bucket, and inserts `pending_preview` rows into
 * `public.extraction_inbox` for review on /staff/snap-read.html.
 *
 * Required Cloudflare Worker Secrets (Settings -> Variables and Secrets):
 *   EG_SUPABASE_URL          (e.g. https://cyxomkhydsmttefanalx.supabase.co)
 *   EG_SUPABASE_SERVICE_KEY  (service_role secret key for EG)
 *   WG_SUPABASE_URL          (e.g. https://dtyyptbqbwvwxvtexenr.supabase.co)
 *   WG_SUPABASE_SERVICE_KEY  (service_role secret key for WG)
 *
 * Optional:
 *   ALLOWED_SENDERS          (comma-separated allowlist; leave unset to accept any sender)
 */

const ALLOWED_MIME = new Set([
  "image/webp",
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

const EXT_BY_MIME = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB (matches extraction-inbox bucket limit)

function normalizeMime(ct, filename) {
  let mime = String(ct || "").split(";")[0].trim().toLowerCase();
  if (mime === "image/jpg") mime = "image/jpeg";
  if (ALLOWED_MIME.has(mime)) return mime;
  const fn = String(filename || "").toLowerCase();
  if (fn.endsWith(".webp")) return "image/webp";
  if (fn.endsWith(".jpg") || fn.endsWith(".jpeg")) return "image/jpeg";
  if (fn.endsWith(".png")) return "image/png";
  if (fn.endsWith(".pdf")) return "application/pdf";
  return "";
}

function parseHeaders(rawHeaders) {
  const unfolded = rawHeaders.replace(/\r?\n[ \t]+/g, " ");
  const out = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    out[k] = v;
  }
  return out;
}

function extractParam(headerVal, paramName) {
  const re = new RegExp(`${paramName}\\s*=\\s*(?:"([^"]+)"|([^;\\s]+))`, "i");
  const m = String(headerVal || "").match(re);
  return m ? (m[1] || m[2] || "").trim() : "";
}

function base64ToBytes(b64) {
  const clean = b64.replace(/[\r\n\s]/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function extractAttachments(rawMime, out = []) {
  const sepIdx = rawMime.search(/\r?\n\r?\n/);
  if (sepIdx === -1) return out;

  const headerBlock = rawMime.slice(0, sepIdx);
  const body = rawMime.slice(sepIdx).replace(/^\r?\n\r?\n/, "");
  const headers = parseHeaders(headerBlock);
  const ct = headers["content-type"] || "";
  const disp = headers["content-disposition"] || "";
  const enc = (headers["content-transfer-encoding"] || "").toLowerCase().trim();

  if (/^multipart\//i.test(ct)) {
    const boundary = extractParam(ct, "boundary");
    if (!boundary) return out;
    const delim = `--${boundary}`;
    const parts = body.split(delim);
    for (let i = 1; i < parts.length; i++) {
      let part = parts[i];
      if (part.startsWith("--")) break; // closing boundary
      part = part.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
      extractAttachments(part, out);
    }
    return out;
  }

  const filename = extractParam(disp, "filename") || extractParam(ct, "name") || "";
  const mime = normalizeMime(ct, filename);
  if (!mime) return out;

  if (enc === "base64") {
    try {
      const bytes = base64ToBytes(body);
      if (bytes.length > 0 && bytes.length <= MAX_BYTES) {
        out.push({ mime, filename: filename || `flyer.${EXT_BY_MIME[mime]}`, bytes });
      }
    } catch {
      // ignore malformed base64 part
    }
  }
  return out;
}

function resolveTarget(toAddress, env) {
  const to = String(toAddress || "").toLowerCase();
  if (to.includes("welcomeeg.ca")) {
    return {
      url: (env.EG_SUPABASE_URL || "https://cyxomkhydsmttefanalx.supabase.co").replace(/\/$/, ""),
      key: env.EG_SUPABASE_SERVICE_KEY || "",
      site: "welcomeeg.ca",
    };
  }
  if (to.includes("welcomegeorgina.ca")) {
    return {
      url: (env.WG_SUPABASE_URL || "https://dtyyptbqbwvwxvtexenr.supabase.co").replace(/\/$/, ""),
      key: env.WG_SUPABASE_SERVICE_KEY || "",
      site: "welcomegeorgina.ca",
    };
  }
  return {
    url: (env.SUPABASE_URL || "").replace(/\/$/, ""),
    key: env.SUPABASE_SERVICE_KEY || "",
    site: to,
  };
}

export default {
  async email(message, env, ctx) {
    try {
      const sender = String(message.from || "").trim().toLowerCase();
      const allowRaw = String(env.ALLOWED_SENDERS || "").trim();
      if (allowRaw) {
        const allowed = new Set(allowRaw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
        if (!allowed.has(sender)) {
          message.setReject("Sender not authorized.");
          return;
        }
      }

      const target = resolveTarget(message.to, env);
      if (!target.url || !target.key) {
        console.error(`Missing Supabase credentials for ${target.site}`);
        return;
      }

      const rawText = await new Response(message.raw).text();
      const attachments = extractAttachments(rawText);
      if (!attachments.length) {
        console.log(`No supported image/PDF attachments from ${sender} to ${message.to}`);
        return;
      }

      const subject = String(message.headers.get("subject") || "Emailed Flyer / Menu").slice(0, 200);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");

      for (const att of attachments.slice(0, 5)) {
        const ext = EXT_BY_MIME[att.mime] || "bin";
        const rand = crypto.randomUUID().slice(0, 8);
        const storagePath = `email/${stamp}_${rand}.${ext}`;

        const upResp = await fetch(`${target.url}/storage/v1/object/extraction-inbox/${storagePath}`, {
          method: "POST",
          headers: {
            apikey: target.key,
            Authorization: `Bearer ${target.key}`,
            "Content-Type": att.mime,
            "x-upsert": "false",
          },
          body: att.bytes,
        });

        if (!upResp.ok) {
          console.error(`Storage upload failed (${upResp.status}): ${await upResp.text()}`);
          continue;
        }

        const insResp = await fetch(`${target.url}/rest/v1/extraction_inbox`, {
          method: "POST",
          headers: {
            apikey: target.key,
            Authorization: `Bearer ${target.key}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            source_type: "email",
            sender_email: sender,
            subject,
            storage_path: storagePath,
            mime_type: att.mime,
            status: "pending_preview",
          }),
        });

        if (!insResp.ok) {
          console.error(`DB insert failed (${insResp.status}): ${await insResp.text()}`);
        }
      }
    } catch (err) {
      console.error("flyers-email-worker error:", err);
    }
  },
};
