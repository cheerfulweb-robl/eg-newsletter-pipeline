// Community Maps: maps-admin Edge Function (Bite 3)
// Admin-only moderation endpoint for York Region Lights / Community Maps.
// Verifies admin JWT (blocks viewers) and proxies private community_maps RPCs + signed photo URLs.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const ALLOWED_ORIGINS = new Set([
  "https://welcomegeorgina.ca",
  "https://www.welcomegeorgina.ca",
  "https://welcomeeg.ca",
  "https://www.welcomeeg.ca",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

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

function anonKey(): string {
  return Deno.env.get("SUPABASE_ANON_KEY") || "";
}

async function verifyAdminOnProject(
  baseUrl: string,
  anon: string,
  svc: string,
  token: string
): Promise<{ ok: boolean; userId: string }> {
  if (!baseUrl || !anon || !svc || !token || token === anon) return { ok: false, userId: "" };
  try {
    const uResp = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${token}` },
    });
    if (!uResp.ok) return { ok: false, userId: "" };
    const user = await uResp.json();
    if (!user?.id) return { ok: false, userId: "" };

    const pResp = await fetch(
      `${baseUrl}/rest/v1/user_profiles?select=role,active&id=eq.${encodeURIComponent(user.id)}&limit=1`,
      { headers: { apikey: svc, Authorization: `Bearer ${svc}` } }
    );
    if (!pResp.ok) return { ok: false, userId: "" };
    const rows = await pResp.json();
    const prof = rows?.[0];
    const role = String(prof?.role || "").toLowerCase();
    const ok = Boolean(prof?.active === true && ["admin", "super_admin"].includes(role));
    return { ok, userId: String(user.id) };
  } catch {
    return { ok: false, userId: "" };
  }
}

async function verifyAdminCaller(req: Request): Promise<{ ok: boolean; userId: string }> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, userId: "" };

  const primary = await verifyAdminOnProject(sbUrl(), anonKey(), svcKey(), token);
  if (primary.ok) return primary;

  // Optional: allow verified East Gwillimbury admins when EG_SUPABASE_* secrets are configured
  const egUrl = (Deno.env.get("EG_SUPABASE_URL") || "").replace(/\/$/, "");
  const egAnon = Deno.env.get("EG_SUPABASE_ANON_KEY") || "";
  const egSvc = Deno.env.get("EG_SUPABASE_SERVICE_ROLE_KEY") || "";
  if (egUrl && egAnon && egSvc) {
    return await verifyAdminOnProject(egUrl, egAnon, egSvc, token);
  }
  return { ok: false, userId: "" };
}

async function sbRpc(fnName: string, params: Record<string, unknown>): Promise<any> {
  const resp = await fetch(`${sbUrl()}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: svcKey(),
      Authorization: `Bearer ${svcKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params),
  });
  const text = await resp.text();
  if (!resp.ok) throw new Error(`RPC ${fnName} ${resp.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function signPendingPhotoUrl(objectPath: string): Promise<string | null> {
  if (!objectPath) return null;
  const resp = await fetch(`${sbUrl()}/storage/v1/object/sign/maps-pending-photos/${objectPath}`, {
    method: "POST",
    headers: { apikey: svcKey(), Authorization: `Bearer ${svcKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 900 }),
  });
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  return data?.signedURL ? `${sbUrl()}/storage/v1${data.signedURL}` : null;
}

async function promotePhotoToPublic(privateKey: string): Promise<string | null> {
  if (!privateKey) return null;
  const dlResp = await fetch(`${sbUrl()}/storage/v1/object/authenticated/maps-pending-photos/${privateKey}`, {
    headers: { apikey: svcKey(), Authorization: `Bearer ${svcKey()}` },
  });
  if (!dlResp.ok) return null;
  const contentType = dlResp.headers.get("content-type") || "image/jpeg";
  const bytes = await dlResp.arrayBuffer();
  const fileName = privateKey.split("/").pop() || `${crypto.randomUUID()}.jpg`;
  const publicPath = `displays/${crypto.randomUUID()}-${fileName}`;

  const upResp = await fetch(`${sbUrl()}/storage/v1/object/maps-public-photos/${publicPath}`, {
    method: "POST",
    headers: {
      apikey: svcKey(),
      Authorization: `Bearer ${svcKey()}`,
      "Content-Type": contentType,
      "x-upsert": "true",
    },
    body: bytes,
  });
  if (!upResp.ok) return null;
  return `${sbUrl()}/storage/v1/object/public/maps-public-photos/${publicPath}`;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, req);

  const caller = await verifyAdminCaller(req);
  if (!caller.ok) return json({ error: "Admin authentication required." }, 403, req);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400, req);
  }

  const action = String(body.action || "list").trim().toLowerCase();

  try {
    if (action === "list") {
      const data = await sbRpc("cm_rpc_admin_list", {
        p_season_slug: String(body.season_slug || "light-up-york-region-2026"),
      });
      const submissions = Array.isArray(data?.submissions) ? data.submissions : [];
      const displays = Array.isArray(data?.displays) ? data.displays : [];
      const allPhotoRows = [...submissions, ...displays].flatMap((row: any) =>
        (Array.isArray(row.photos) ? row.photos : []).filter((ph: any) => ph.private_key && !ph.public_url)
      );
      await Promise.all(
        allPhotoRows.map(async (ph: any) => {
          ph.signed_url = await signPendingPhotoUrl(String(ph.private_key));
        })
      );
      return json(data, 200, req);
    }

    if (action === "approve_photos" || action === "reject_photos") {
      const res = await sbRpc("cm_rpc_admin_moderate_photos", {
        p_payload: {
          action,
          actor_id: caller.userId,
          submission_id: body.submission_id || null,
          photo_ids: Array.isArray(body.photo_ids) ? body.photo_ids : [],
          reason: body.reason || null,
        },
      });
      if (action === "approve_photos" && res?.ok && res?.display_id && Array.isArray(res?.photos)) {
        for (const ph of res.photos) {
          if (ph?.id && ph?.private_key && !ph?.public_url) {
            const pubUrl = await promotePhotoToPublic(String(ph.private_key));
            if (pubUrl) {
              await sbRpc("cm_rpc_admin_publish_photo", {
                p_photo_id: String(ph.id),
                p_display_id: String(res.display_id),
                p_public_url: pubUrl,
              });
            }
          }
        }
      }
      return json(res, res?.ok ? 200 : 400, req);
    }

    const moderatePayload: Record<string, unknown> = {
      action,
      actor_id: caller.userId,
      submission_id: body.submission_id || null,
      display_id: body.display_id || null,
      report_id: body.report_id || null,
      reason: body.reason || null,
    };
    const passthroughKeys = [
      "title",
      "description",
      "public_address_label",
      "viewing_hours",
      "public_precision",
      "public_lat",
      "public_lon",
      "lat",
      "lon",
      "private_address",
      "street_name",
      "community_slug",
      "nomination_kind",
      "consent_scope",
      "features",
      "status",
    ];
    for (const key of passthroughKeys) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        moderatePayload[key] = body[key];
      }
    }

    const res = await sbRpc("cm_rpc_admin_moderate", {
      p_payload: moderatePayload,
    });

    if (action === "approve" && res?.ok && res?.display_id && Array.isArray(body.approve_photos)) {
      for (const ph of body.approve_photos) {
        if (ph?.id && ph?.private_key && !ph?.public_url) {
          const pubUrl = await promotePhotoToPublic(String(ph.private_key));
          if (pubUrl) {
            await sbRpc("cm_rpc_admin_publish_photo", {
              p_photo_id: String(ph.id),
              p_display_id: String(res.display_id),
              p_public_url: pubUrl,
            });
          }
        }
      }
    }

    return json(res, res?.ok ? 200 : 400, req);
  } catch (err: any) {
    return json({ ok: false, error: err?.message || "Moderation request failed." }, 500, req);
  }
});
