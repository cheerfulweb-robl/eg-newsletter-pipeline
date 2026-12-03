// Community Maps: maps-submit Edge Function (Bite 2)
// Handles public display submissions (Turnstile + email verification + throttled geocoding),
// private pending photo upload authorization, and instant homeowner takedown / confirmations.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const ALLOWED_ORIGINS = new Set([
  "https://welcomegeorgina.ca",
  "https://www.welcomegeorgina.ca",
  "https://welcomeeg.ca",
  "https://www.welcomeeg.ca",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const ALLOWED_TURNSTILE_HOSTS = new Set([
  "welcomegeorgina.ca",
  "www.welcomegeorgina.ca",
  "welcomeeg.ca",
  "www.welcomeeg.ca",
  "localhost",
  "127.0.0.1",
]);

const YORK_SIMCOE_BOUNDS = { minLat: 43.8, maxLat: 44.5, minLon: -79.8, maxLon: -79.0 };
const ALLOWED_PHOTO_EXT = new Set(["jpg", "jpeg", "png", "webp"]);
const ALLOWED_VOTE_CATEGORIES = new Set(["best_overall", "best_music", "most_creative", "kids_favourite"]);

function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://welcomegeorgina.ca",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

function sbUrl(): string {
  return (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
}

function svcKey(): string {
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

async function sbRpc(fnName: string, params: Record<string, unknown>): Promise<any> {
  const key = svcKey();
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY not configured");
  const resp = await fetch(`${sbUrl()}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params),
  });
  const text = await resp.text();
  if (!resp.ok) throw new Error(`RPC ${fnName} ${resp.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashClientIp(req: Request): Promise<string> {
  const raw =
    req.headers.get("cf-connecting-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown";
  const salt = Deno.env.get("CM_HASH_SALT") || "cm-maps-salt-v1";
  return (await sha256Hex(`${salt}:ip:${raw}`)).slice(0, 24);
}

async function verifyTurnstile(token: string, req: Request): Promise<{ ok: boolean; error?: string }> {
  const secret = (Deno.env.get("TURNSTILE_SECRET_KEY") || "").trim();
  if (!secret) {
    // Allow local dev when TURNSTILE_SECRET_KEY is not yet configured; fail closed in production if needed
    return { ok: false, error: "Verification service not configured." };
  }
  if (!token) return { ok: false, error: "Please complete the human verification check." };

  const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "";
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", ip);

  const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  const data = await resp.json().catch(() => ({}));
  if (!data?.success) {
    console.error("Turnstile siteverify failed:", JSON.stringify({ codes: data?.["error-codes"], host: data?.hostname }));
    return { ok: false, error: "Human verification failed. Please retry." };
  }
  if (data.hostname && !ALLOWED_TURNSTILE_HOSTS.has(String(data.hostname).toLowerCase())) {
    return { ok: false, error: "Verification hostname mismatch." };
  }
  return { ok: true };
}

async function signVerifyToken(submissionId: string, expMs: number): Promise<string> {
  const secret = Deno.env.get("CM_TOKEN_SECRET") || svcKey();
  const payload = `${submissionId}.${expMs}`;
  const sig = (await sha256Hex(`${secret}:${payload}`)).slice(0, 32);
  return `${payload}.${sig}`;
}

async function verifyTokenSignature(token: string): Promise<string | null> {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [subId, expStr, sig] = parts;
  const expMs = Number(expStr);
  if (!subId || !Number.isFinite(expMs) || expMs < Date.now()) return null;
  const expected = await signVerifyToken(subId, expMs);
  const expectedSig = expected.split(".")[2];
  if (sig.length !== expectedSig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  return diff === 0 ? subId : null;
}

function inBounds(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= YORK_SIMCOE_BOUNDS.minLat &&
    lat <= YORK_SIMCOE_BOUNDS.maxLat &&
    lon >= YORK_SIMCOE_BOUNDS.minLon &&
    lon <= YORK_SIMCOE_BOUNDS.maxLon
  );
}

async function geocodeAddress(address: string, community: string): Promise<{ lat: number; lon: number; formatted: string } | null> {
  const query = `${address}, ${community}, Ontario, Canada`;
  const key = await sha256Hex(query.toLowerCase());
  const cached = await sbRpc("cm_rpc_geocode_get", { p_query_key: key });
  if (cached && inBounds(Number(cached.lat), Number(cached.lon))) {
    return { lat: Number(cached.lat), lon: Number(cached.lon), formatted: String(cached.formatted_address || query) };
  }

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca&q=${encodeURIComponent(query)}`;
  const resp = await fetch(url, {
    headers: { "User-Agent": "WelcomeCommunityMaps/1.0 (+https://welcomegeorgina.ca)", Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) return null;
  const rows = await resp.json().catch(() => []);
  const first = Array.isArray(rows) ? rows[0] : null;
  if (!first) return null;
  const lat = Number(first.lat);
  const lon = Number(first.lon);
  if (!inBounds(lat, lon)) return null;
  const formatted = String(first.display_name || query).slice(0, 240);
  await sbRpc("cm_rpc_geocode_put", {
    p_query_key: key,
    p_lat: lat,
    p_lon: lon,
    p_formatted_address: formatted,
    p_provider: "nominatim",
  }).catch(() => null);
  return { lat, lon, formatted };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, req);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400, req);
  }

  const action = String(body.action || "submit").trim().toLowerCase();
  const ipHash = await hashClientIp(req);

  // Action 1: Verify email token
  if (action === "verify_email") {
    const subId = await verifyTokenSignature(String(body.token || ""));
    if (!subId) return json({ error: "Verification link is invalid or expired." }, 400, req);
    const res = await sbRpc("cm_rpc_verify_submission_email", { p_submission_id: subId });
    return json(res, res?.ok ? 200 : 400, req);
  }

  // Action 1b: Request Magic Link to edit own display / hide exact address
  if (action === "request_edit_link") {
    const ts = await verifyTurnstile(String(body.turnstile_token || ""), req);
    if (!ts.ok) return json({ error: ts.error }, 400, req);

    const displayId = String(body.display_id || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/i.test(displayId)) return json({ error: "Invalid display ID." }, 400, req);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Valid email address is required." }, 400, req);

    const allowed = await sbRpc("cm_rpc_rate_allow", { p_key: `edit_link:${ipHash}`, p_max: 10, p_window_seconds: 86400 });
    if (!allowed) return json({ error: "Too many edit link requests. Please try again tomorrow." }, 429, req);

    const hit = await sbRpc("cm_rpc_owner_lookup_for_edit", { p_display_id: displayId, p_email: email });
    if (hit?.ok && hit?.id) {
      const editToken = await signVerifyToken(`edit:${hit.id}`, Date.now() + 24 * 3600 * 1000);
      const siteBase = ALLOWED_ORIGINS.has(req.headers.get("origin") || "")
        ? String(req.headers.get("origin"))
        : "https://welcomegeorgina.ca";
      const editUrl = `${siteBase}/christmas-lights?edit_token=${encodeURIComponent(editToken)}`;
      const logoUrl = siteBase.includes("welcomeeg.ca")
        ? "https://welcomeeg.ca/welcomeeg-logo-header.png"
        : "https://welcomegeorgina.ca/welcomegeorgina-logo-header.png";

      await fetch(`${sbUrl()}/functions/v1/send-email`, {
        method: "POST",
        headers: { apikey: svcKey(), Authorization: `Bearer ${svcKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          formType: "newsletter_dispatch",
          record: {
            email,
            subject: "Edit your York Region Lights display",
            html_body: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;"><div style="background:#ffffff;padding:0 0 16px 0;margin-bottom:16px;border-bottom:1px solid #e2e8f0;text-align:center;"><a href="${siteBase}/" style="text-decoration:none;display:inline-block;"><img src="${logoUrl}" alt="Community Logo" style="max-width:260px;height:auto;border:0;display:block;margin:0 auto;" /></a></div><p>Use this Magic Link to edit <strong>${String(hit.title || "your display").replace(/[<>&]/g, "")}</strong> or hide your exact street number on York Region Lights:</p><p><a href="${editUrl}" style="display:inline-block;padding:12px 20px;background:#00008b;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Edit My Display</a></p><p style="font-size:12px;color:#64748b;">This link expires in 24 hours. If you did not request this, you can safely ignore this email.</p></div>`,
          },
        }),
      }).catch(() => null);
    }

    return json({ ok: true, message: "If that email matches the display owner, a Magic Edit Link has been sent to your inbox." }, 200, req);
  }

  // Action 1c: Load display details from verified Magic Edit Link token
  if (action === "load_edit_display") {
    const raw = await verifyTokenSignature(String(body.token || ""));
    if (!raw || !raw.startsWith("edit:")) return json({ error: "Magic Edit Link is invalid or expired." }, 400, req);
    const displayId = raw.slice(5);
    const res = await sbRpc("cm_rpc_owner_get_display", { p_display_id: displayId });
    return json(res, res?.ok ? 200 : 400, req);
  }

  // Action 1d: Save display edits / hide exact address from verified Magic Edit Link token
  if (action === "save_edit_display") {
    const raw = await verifyTokenSignature(String(body.token || ""));
    if (!raw || !raw.startsWith("edit:")) return json({ error: "Magic Edit Link is invalid or expired." }, 400, req);
    const displayId = raw.slice(5);
    const payload = {
      title: String(body.title || "").trim(),
      viewing_hours: String(body.viewing_hours || "").trim(),
      description: String(body.description || "").trim(),
      features: Array.isArray(body.features) ? body.features : [],
      hide_exact_address: Boolean(body.hide_exact_address),
    };
    const res = await sbRpc("cm_rpc_owner_save_display", { p_display_id: displayId, p_payload: payload });
    return json(res, res?.ok ? 200 : 400, req);
  }

  // Action 2: Authorize private pending photo upload (returns signed upload URL)
  if (action === "authorize_upload") {
    const subId = String(body.submission_id || "").trim();
    const ext = String(body.ext || "").trim().toLowerCase().replace(/^\./, "");
    const sha = String(body.sha256 || "").trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/i.test(subId)) return json({ error: "Invalid submission ID." }, 400, req);
    if (!ALLOWED_PHOTO_EXT.has(ext)) return json({ error: "Only JPG, PNG, or WebP photos are allowed." }, 400, req);
    if (!/^[0-9a-f]{64}$/.test(sha)) return json({ error: "Invalid photo hash." }, 400, req);

    const allowed = await sbRpc("cm_rpc_rate_allow", { p_key: `upload:${ipHash}`, p_max: 20, p_window_seconds: 86400 });
    if (!allowed) return json({ error: "Upload rate limit reached. Please try again tomorrow." }, 429, req);

    // Verify submission exists and is still in an uploadable pending state
    const subCheck = await fetch(
      `${sbUrl()}/rest/v1/submissions?select=id,status&id=eq.${encodeURIComponent(subId)}&limit=1`,
      {
        headers: {
          apikey: svcKey(),
          Authorization: `Bearer ${svcKey()}`,
          "Accept-Profile": "community_maps",
        },
      }
    );
    const subRows = subCheck.ok ? await subCheck.json().catch(() => []) : [];
    const subStatus = String(subRows?.[0]?.status || "");
    if (!subRows?.length || !["pending_email", "pending_review", "pending_consent"].includes(subStatus)) {
      return json({ error: "Submission not found or no longer accepting uploads." }, 400, req);
    }

    const objectPath = `submissions/${subId}/${crypto.randomUUID()}.${ext}`;
    const signResp = await fetch(`${sbUrl()}/storage/v1/object/upload/sign/maps-pending-photos/${objectPath}`, {
      method: "POST",
      headers: { apikey: svcKey(), Authorization: `Bearer ${svcKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!signResp.ok) return json({ error: "Could not authorize photo upload." }, 500, req);
    const signData = await signResp.json();
    await sbRpc("cm_rpc_record_photo", {
      p_payload: { submission_id: subId, private_key: objectPath, sha256: sha, alt_text: String(body.alt_text || "") },
    });
    return json({ ok: true, signed_url: `${sbUrl()}/storage/v1${signData.url}`, object_path: objectPath }, 200, req);
  }

  // Action 2.5: Cast category vote (1 per voter/display/category/season)
  if (action === "vote") {
    const displayId = String(body.display_id || "").trim();
    const category = String(body.category || "best_overall").trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/i.test(displayId)) return json({ error: "Invalid display ID." }, 400, req);
    if (!ALLOWED_VOTE_CATEGORIES.has(category)) return json({ error: "Invalid vote category." }, 400, req);

    const allowed = await sbRpc("cm_rpc_rate_allow", { p_key: `vote:${ipHash}`, p_max: 25, p_window_seconds: 86400 });
    if (!allowed) return json({ error: "Daily vote limit reached." }, 429, req);

    const res = await sbRpc("cm_rpc_cast_vote", {
      p_payload: { display_id: displayId, category, voter_key_hash: ipHash },
    });
    return json(res, res?.ok ? 200 : 400, req);
  }

  // Action 3: Report, instant homeowner removal, or community confirmation
  if (action === "report_or_remove") {
    const subAction = String(body.sub_action || "report").trim().toLowerCase();
    const displayId = String(body.display_id || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(displayId)) return json({ error: "Invalid display ID." }, 400, req);

    if (subAction === "remove_homeowner") {
      const ts = await verifyTurnstile(String(body.turnstile_token || ""), req);
      if (!ts.ok) return json({ error: ts.error }, 403, req);
    }

    const allowed = await sbRpc("cm_rpc_rate_allow", { p_key: `report:${ipHash}`, p_max: 15, p_window_seconds: 86400 });
    if (!allowed) return json({ error: "Too many requests. Please try again later." }, 429, req);

    const res = await sbRpc("cm_rpc_report_or_remove", {
      p_payload: {
        display_id: displayId,
        action: subAction,
        reason: String(body.reason || ""),
        private_details: String(body.private_details || ""),
        verifier_key_hash: ipHash,
      },
    });
    return json(res, res?.ok ? 200 : 400, req);
  }

  // Default Action: Submit a display
  const ts = await verifyTurnstile(String(body.turnstile_token || ""), req);
  if (!ts.ok) return json({ error: ts.error }, 403, req);

  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Please enter a valid email address." }, 400, req);

  const emailHash = await sha256Hex(`${Deno.env.get("CM_HASH_SALT") || "cm-maps-salt-v1"}:email:${email}`);
  const ipOk = await sbRpc("cm_rpc_rate_allow", { p_key: `sub_ip:${ipHash}`, p_max: 10, p_window_seconds: 86400 });
  const emailOk = await sbRpc("cm_rpc_rate_allow", { p_key: `sub_email:${emailHash}`, p_max: 3, p_window_seconds: 86400 });
  if (!ipOk || !emailOk) return json({ error: "Daily submission limit reached." }, 429, req);

  const address = String(body.address || "").trim();
  const communitySlug = String(body.community_slug || "").trim().toLowerCase();
  const title = String(body.title || "").trim();
  if (address.length < 4 || title.length < 3 || !communitySlug) {
    return json({ error: "Please enter a title, street address, and community." }, 400, req);
  }

  let lat = Number(body.lat);
  let lon = Number(body.lon);
  if (!inBounds(lat, lon)) {
    const geo = await geocodeAddress(address, communitySlug);
    if (!geo) return json({ error: "Could not locate that address in York Region. Please drop a pin on the map." }, 400, req);
    lat = geo.lat;
    lon = geo.lon;
  }

  const res = await sbRpc("cm_rpc_create_submission", {
    p_payload: {
      idempotency_key: body.idempotency_key || null,
      community_slug: communitySlug,
      season_slug: body.season_slug || "light-up-york-region-2026",
      normalized_address: address,
      private_address: address,
      street_name: body.street_name || null,
      lat,
      lon,
      nomination_kind: body.nomination_kind || "homeowner",
      email_hash: emailHash,
      source_site_id: body.source_site_id || "welcomegeorgina.ca",
      title,
      description: String(body.description || ""),
      viewing_hours: String(body.viewing_hours || ""),
      features: Array.isArray(body.features) ? body.features.slice(0, 10) : [],
      consent_exact_address: body.consent_exact_address === true,
      evidence: { ip_hash: ipHash },
    },
  });

  if (!res?.ok) return json(res, 400, req);

  // Send email verification link (best-effort)
  const verifyToken = await signVerifyToken(String(res.submission_id), Date.now() + 48 * 3600 * 1000);
  const siteBase = ALLOWED_ORIGINS.has(req.headers.get("origin") || "")
    ? String(req.headers.get("origin"))
    : "https://welcomegeorgina.ca";
  const verifyUrl = `${siteBase}/christmas-lights?verify=${encodeURIComponent(verifyToken)}`;

  const logoUrl = siteBase.includes("welcomeeg.ca")
    ? "https://welcomeeg.ca/welcomeeg.ca-TRANS350x70-1.svg"
    : "https://welcomegeorgina.ca/welcomegeorgina-TRANS350x70-1.svg";

  await fetch(`${sbUrl()}/functions/v1/send-email`, {
    method: "POST",
    headers: { apikey: svcKey(), Authorization: `Bearer ${svcKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      formType: "newsletter_dispatch",
      record: {
        email,
        subject: "Verify your York Region Lights submission",
        html_body: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;"><div style="background:#ffffff;padding:0 0 16px 0;margin-bottom:16px;border-bottom:1px solid #e2e8f0;text-align:center;"><a href="${siteBase}/" style="text-decoration:none;display:inline-block;"><img src="${logoUrl}" alt="Community Logo" style="max-width:260px;height:auto;border:0;display:block;margin:0 auto;" /></a></div><p>Thanks for submitting <strong>${title.replace(/[<>&]/g, "")}</strong> to York Region Lights.</p><p><a href="${verifyUrl}">Click here to verify your email</a> (expires in 48 hours).</p></div>`,
      },
    }),
  }).catch(() => null);

  return json({ ok: true, submission_id: res.submission_id, status: res.status }, 200, req);
});
