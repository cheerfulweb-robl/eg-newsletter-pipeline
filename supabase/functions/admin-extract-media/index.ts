// admin-extract-media: Admin-gated OCR & AI extraction for menu photos, flyers, and PDFs (Google Gemini).
// Only runs when an authenticated admin explicitly clicks "Read with AI" after previewing.
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional, defaults to gemini-3.8-flash)
// Deploy: npx supabase functions deploy admin-extract-media --project-ref cyxomkhydsmttefanalx

const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
function resolveGeminiModel(...envKeys: string[]): string {
  for (const k of envKeys) {
    const v = (Deno.env.get(k) || "").trim();
    if (v && /^gemini-/i.test(v)) return v;
  }
  return DEFAULT_GEMINI_MODEL;
}
const MODEL = resolveGeminiModel("GEMINI_MODEL", "MEDIA_EXTRACT_MODEL");

const ALLOWED_ORIGINS = new Set([
  "https://welcomeeg.ca",
  "https://www.welcomeeg.ca",
  "https://welcomegeorgina.ca",
  "https://www.welcomegeorgina.ca",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://welcomeeg.ca",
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

async function callerIsAdmin(req: Request): Promise<boolean> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const url = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!token || !url || !anon || token === anon) return false;
  try {
    if (svc) {
      const userResp = await fetch(`${url}/auth/v1/user`, {
        headers: { apikey: anon, Authorization: `Bearer ${token}` },
      });
      if (!userResp.ok) return false;
      const user = await userResp.json();
      if (!user?.id) return false;

      const profResp = await fetch(
        `${url}/rest/v1/user_profiles?select=role,active&id=eq.${encodeURIComponent(user.id)}&limit=1`,
        { headers: { apikey: svc, Authorization: `Bearer ${svc}` } }
      );
      if (!profResp.ok) return false;
      const rows = await profResp.json();
      const prof = rows?.[0];
      const role = String(prof?.role || "").toLowerCase();
      return Boolean(prof?.active === true && ["admin", "super_admin"].includes(role));
    }

    const resp = await fetch(`${url}/rest/v1/rpc/is_admin`, {
      method: "POST",
      headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
    });
    return resp.ok && (await resp.json()) === true;
  } catch {
    return false;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function detectMimeFromBase64(b64: string, fallback: string): string {
  const head = b64.slice(0, 16);
  if (head.startsWith("iVBORw0KGgo")) return "image/png";
  if (head.startsWith("/9j/")) return "image/jpeg";
  if (head.startsWith("R0lGOD")) return "image/gif";
  if (head.startsWith("UklGR")) return "image/webp";
  if (head.startsWith("JVBERi0")) return "application/pdf";
  return fallback;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, req);

  if (!(await callerIsAdmin(req))) {
    return json({ error: "Admin authentication required." }, 403, req);
  }

  const apiKey = (Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY") || "").trim();
  if (!apiKey) return json({ error: "GEMINI_API_KEY not configured in Supabase Edge Function secrets." }, 500, req);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400, req);
  }

  const targetKind = String(body.target_kind || "menu").trim().toLowerCase();
  const businessName = String(body.business_name || "").trim();
  const storagePath = String(body.storage_path || "").trim();
  let mimeType = String(body.mime_type || "image/webp").trim().toLowerCase();
  let base64Data = String(body.image_base64 || "").replace(/^data:[^;]+;base64,/, "").trim();

  if (!base64Data && storagePath) {
    if (storagePath.startsWith("/") || storagePath.includes("..") || !/^[a-zA-Z0-9/_.-]+$/.test(storagePath)) {
      return json({ error: "Invalid storage path." }, 400, req);
    }
    const sbUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const dl = await fetch(`${sbUrl}/storage/v1/object/authenticated/extraction-inbox/${storagePath}`, {
      headers: { apikey: svcKey, Authorization: `Bearer ${svcKey}` },
    });
    if (!dl.ok) return json({ error: "Could not read file from extraction-inbox." }, 400, req);
    mimeType = dl.headers.get("content-type") || mimeType;
    base64Data = bytesToBase64(new Uint8Array(await dl.arrayBuffer()));
  }

  if (!base64Data) return json({ error: "No image or PDF provided." }, 400, req);

  mimeType = detectMimeFromBase64(base64Data, mimeType);
  const isPdf = mimeType === "application/pdf";
  const allowedImg = new Set(["image/webp", "image/jpeg", "image/png", "image/gif"]);
  if (!isPdf && !allowedImg.has(mimeType)) {
    return json({ error: "Unsupported file type. Use WebP, JPG, PNG, or PDF." }, 400, req);
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

  let instruction = "";
  if (targetKind === "menu") {
    instruction = `Read this restaurant menu board, paper menu, or specials sheet${businessName ? ` for "${businessName}"` : ""}.
Return ONLY valid JSON with this exact shape:
{
  "sections": [
    { "name": "Section Name (e.g. Mains, Starters, Daily Specials)", "items": [ { "name": "Item Name", "price": "$14.99 or null", "description": "Short legible description or null" } ] }
  ],
  "warnings": ["List any blurry, cut-off, or unreadable areas"]
}
Rules: Transcribe ONLY items, prices, and descriptions actually visible in the image/PDF. Never invent prices or items.`;
  } else if (targetKind === "business_info" || targetKind === "create_business") {
    instruction = `Today in Ontario is ${today}. Read this business card, brochure, storefront sign, holiday hours notice, or company flyer${businessName ? ` for "${businessName}"` : ""}.
Return ONLY valid JSON:
{
  "business_name": "Business name shown on image or null",
  "category": "Best match from: Arts & Culture | Automotive | Bakery & Cafe | Community Organization | Dining & Restaurant | Health & Wellness | Home & Garden Services | Library & Learning | Local Business | Marine & Waterfront | Municipal Government | Professional Services | Recreation & Parks | Retail & Shopping | Tourism & Accommodation (or null)",
  "description": "1-3 plain sentences describing the business and services shown (leave null if this image is ONLY a temporary holiday hours / closure notice)",
  "hours": "Regular operating hours if shown (e.g. Mon-Fri 9 AM - 5 PM) or null",
  "special_notice": "Full verbatim summary of any holiday hours (e.g. Christmas Eve / Boxing Day / New Year's hours), temporary closure, or special announcement shown, or null",
  "special_notice_title": "Short title for the holiday hours / special notice (e.g. Christmas Eve & Holiday Hours) or null",
  "special_notice_start_date": "YYYY-MM-DD start date of the holiday/special notice if dates are shown (resolve year using today=${today}), or null",
  "special_notice_expires_at": "YYYY-MM-DD last active date of the holiday/special notice (when it should stop showing, e.g. 2026-12-24 for Christmas Eve only), or null",
  "detected_kind": "One of: event | dining | sale | business_info (what this image actually is)",
  "title": "Short event/special headline if this is an event/dining/sale flyer, or null",
  "venue_name": "Venue name if this is an event at another venue, or null",
  "date_label": "Human date/time line if this is an event/special flyer, or null",
  "start_date": "YYYY-MM-DD start date if this is an event/special (resolve year using today=${today}), or null",
  "end_date": "YYYY-MM-DD end date if multi-day (resolve year using today=${today}), or null",
  "additional_info": "Any other useful business details visible (contact person/title, email, reservations, social handles, parking, licensing, etc.) or null",
  "phone": "phone number or null",
  "website": "external URL or null",
  "address": "street address or null",
  "community": "town or community name if visible (e.g. Holland Landing, Mount Albert, Queensville, Sharon, River Drive Park, Holt, Franklin, Keswick, Sutton, Pefferlaw) or null",
  "sections": [
    { "name": "Section Name (e.g. Menu, Daily Specials, Services)", "items": [ { "name": "Item Name", "price": "$14.99 or null", "description": "Short legible description or null" } ] }
  ],
  "warnings": ["any unclear or blurry details"]
}
Rules: Transcribe ONLY details actually visible in the image/PDF. If the image is a menu, specials board, or price list, transcribe all legible sections/items into "sections" (otherwise use []). Never invent phone numbers, addresses, hours, prices, or dates.`;
  } else {
    instruction = `Today in Ontario is ${today}. Read this ${targetKind} flyer/poster/special${businessName ? ` for "${businessName}"` : ""}.
Return ONLY valid JSON:
{
  "title": "Short clear title (max 90 chars)",
  "detected_kind": "One of: event | dining | sale | business_info (what this image actually is)",
  "business_name": "Host or business name",
  "venue_name": "Venue or host location name if different from business_name, or null",
  "date_label": "Human date/time line shown on flyer",
  "start_date": "YYYY-MM-DD start date (if no year is printed, resolve to the upcoming date on or after today=${today}) or null",
  "end_date": "YYYY-MM-DD end date (resolve missing year using today=${today}; leave null for single-day events) or null",
  "location": "Venue and street address or null",
  "community": "Town/community if visible (e.g. Holland Landing, Mount Albert, Queensville, Sharon, River Drive Park, Holt, East Gwillimbury) or null",
  "price_text": "Price/deal text or null",
  "hours": "Operating hours if shown or null",
  "phone": "Phone number if shown or null",
  "website": "External URL if printed on the image or null",
  "summary": "1-3 plain sentences of what is offered (never add meta-commentary like 'no further details')",
  "category": "${targetKind === "dining" ? "dining" : targetKind === "sale" ? "special_sale" : "community_events"}",
  "sections": [
    { "name": "Section Name (e.g. Menu, Daily Specials)", "items": [ { "name": "Item Name", "price": "$14.99 or null", "description": "Short legible description or null" } ] }
  ],
  "warnings": ["any missing or blurry details"]
}`;
  }

  let data: any;
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { inline_data: { mime_type: mimeType, data: base64Data } },
                { text: instruction },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: 16384,
            temperature: 0.1,
            thinkingConfig: { thinkingLevel: "LOW" },
          },
        }),
      }
    );
    if (!resp.ok) {
      const errBody = await resp.text();
      if (resp.status === 429) return json({ error: "The Gemini AI service is busy. Wait a minute and try again." }, 429, req);
      if (resp.status === 401 || resp.status === 403) return json({ error: "The Gemini API key was rejected. Check GEMINI_API_KEY in Supabase secrets." }, 500, req);
      return json({ error: `AI service error: ${resp.status} ${errBody.slice(0, 400)}` }, 502, req);
    }
    data = await resp.json();
  } catch (err: any) {
    return json({ error: `AI service error: ${err?.message || String(err)}` }, 502, req);
  }

  const candidate = data?.candidates?.[0];
  const finishReason = candidate?.finishReason || "unknown";
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const text = parts.filter((p: any) => !p?.thought).map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("\n").trim();
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return json({ error: `Could not parse structured output from AI (finishReason=${finishReason}).` }, 500, req);

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return json({ ok: true, target_kind: targetKind, model: MODEL, extracted: parsed }, 200, req);
  } catch {
    return json({ error: `AI returned incomplete/malformed JSON (finishReason=${finishReason}).` }, 500, req);
  }
});
