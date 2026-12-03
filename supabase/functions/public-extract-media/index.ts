// public-extract-media: Public, rate-limited OCR & AI extraction for community submitters
// on Events, Dining, and Sales forms (read-only form pre-fill; zero DB writes).
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional, defaults to gemini-3.8-flash),
//          TURNSTILE_SECRET_KEY (optional; verified when turnstile_token is provided).
// Deploy: npx supabase functions deploy public-extract-media --no-verify-jwt --project-ref cyxomkhydsmttefanalx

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

const MAX_BASE64_LEN = 270_000; // ~200 KB binary cap
const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_MAX_REQUESTS = 8; // max 8 AI scans per IP per hour
const ipHits = new Map<string, number[]>();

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

function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "";
  return xff.split(",")[0].trim() || "unknown";
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, prev);
    return false;
  }
  prev.push(now);
  ipHits.set(ip, prev);
  return true;
}

function detectMimeFromBase64(b64: string, fallback: string): string {
  const head = b64.slice(0, 16);
  if (head.startsWith("iVBORw0KGgo")) return "image/png";
  if (head.startsWith("/9j/")) return "image/jpeg";
  if (head.startsWith("R0lGOD")) return "image/gif";
  if (head.startsWith("UklGR")) return "image/webp";
  return fallback;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, req);

  const origin = req.headers.get("origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json({ error: "Origin not allowed." }, 403, req);
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return json({ error: "Hourly scan limit reached. Please fill in the form manually or try again in an hour." }, 429, req);
  }

  const apiKey = (Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY") || "").trim();
  if (!apiKey) return json({ error: "Scan-to-Read service is not configured yet." }, 500, req);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400, req);
  }

  const turnstileSecret = (Deno.env.get("TURNSTILE_SECRET_KEY") || "").trim();
  const turnstileToken = String(body.turnstile_token || "").trim();
  if (turnstileSecret && turnstileToken) {
    try {
      const verifyResp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: turnstileSecret, response: turnstileToken, remoteip: ip }),
      });
      const verifyJson = await verifyResp.json();
      if (!verifyJson?.success) {
        return json({ error: "Verification check failed. Please try again." }, 403, req);
      }
    } catch {
      // Allow graceful fallback if Turnstile endpoint is temporarily unreachable
    }
  }

  const rawKind = String(body.target_kind || "event").trim().toLowerCase();
  const targetKind = rawKind === "dining" ? "dining" : rawKind === "sale" ? "sale" : (rawKind === "business" || rawKind === "business_info") ? "business_info" : "event";
  let mimeType = String(body.mime_type || "image/webp").trim().toLowerCase();
  const base64Data = String(body.image_base64 || "").replace(/^data:[^;]+;base64,/, "").trim();

  if (!base64Data) return json({ error: "No photo provided." }, 400, req);
  if (base64Data.length > MAX_BASE64_LEN) {
    return json({ error: "Image is too large after compression. Please try a smaller photo." }, 413, req);
  }

  mimeType = detectMimeFromBase64(base64Data, mimeType);
  const allowedImg = new Set(["image/webp", "image/jpeg", "image/png", "image/gif"]);
  if (!allowedImg.has(mimeType)) {
    return json({ error: "Unsupported photo format. Use JPG, PNG, or WebP." }, 400, req);
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const instruction = targetKind === "business_info"
    ? `Today in Ontario is ${today}. Read this business card, brochure, storefront sign, holiday hours notice, or company flyer in East Gwillimbury, Ontario.
Return ONLY valid JSON:
{
  "detected_kind": "One of: event | dining | sale | business_info (what this image actually is)",
  "title": "Short event/special headline if this is an event/dining/sale flyer, or null",
  "business_name": "Business name shown on image or null",
  "venue_name": "Venue name if this is an event at another venue, or null",
  "date_label": "Human date/time line if this is an event/special flyer, or null",
  "start_date": "YYYY-MM-DD start date if this is an event/special (resolve year using today=${today}), or null",
  "end_date": "YYYY-MM-DD end date if multi-day (resolve year using today=${today}), or null",
  "category": "Best match from: Arts & Culture | Automotive | Bakery & Cafe | Community Organization | Dining & Restaurant | Health & Wellness | Home & Garden Services | Library & Learning | Local Business | Marine & Waterfront | Municipal Government | Professional Services | Recreation & Parks | Retail & Shopping | Tourism & Accommodation (or null)",
  "description": "1-3 plain sentences describing the business and services shown",
  "hours": "Regular operating hours if shown or null",
  "special_notice": "Full verbatim summary of any holiday hours, temporary closure, or special announcement shown, or null",
  "special_notice_expires_at": "YYYY-MM-DD last active date of the holiday/special notice (resolve year using today=${today}), or null",
  "additional_info": "Any other useful business details visible or null",
  "phone": "phone number or null",
  "website": "external URL or null",
  "address": "street address or null",
  "community": "Town/community if visible (e.g. Holland Landing, Mount Albert, Queensville, Sharon, River Drive Park, Holt, East Gwillimbury) or null",
  "sections": [
    { "name": "Section Name (e.g. Menu, Daily Specials, Services)", "items": [ { "name": "Item Name", "price": "$14.99 or null", "description": "Short legible description or null" } ] }
  ],
  "warnings": ["any unclear or blurry details"]
}
Rules: Transcribe ONLY details actually visible in the image. Never invent phone numbers, addresses, hours, prices, or dates.`
    : `Today in Ontario is ${today}. Read this ${targetKind} flyer, poster, specials board, or promotional image for a local community listing in East Gwillimbury, Ontario.
Return ONLY valid JSON with this exact shape:
{
  "title": "Short clear title (max 90 chars) or null",
  "detected_kind": "One of: event | dining | sale | business_info (what this image actually is)",
  "business_name": "Business, restaurant, store, or host organization name or null",
  "venue_name": "Venue or host location name if different from business_name, or null",
  "date_label": "Human-readable date/time line shown on flyer or null",
  "start_date": "YYYY-MM-DD start date (if no year is printed, resolve to the upcoming date on or after today=${today}) or null",
  "end_date": "YYYY-MM-DD end date (resolve missing year using today=${today}; leave null for single-day events) or null",
  "location": "Venue name and/or street address or null",
  "community": "Town/community if visible (e.g. Holland Landing, Mount Albert, Queensville, Sharon, River Drive Park, Holt, East Gwillimbury) or null",
  "price_text": "Discount, deal, or price text (e.g. 20% Off, $14.99 Wings) or null",
  "website": "External URL if printed on the image or null",
  "summary": "1-3 plain sentences describing what is offered (never add meta-commentary like 'no further details')",
  "sections": [
    { "name": "Section Name (e.g. Menu, Daily Specials)", "items": [ { "name": "Item Name", "price": "$14.99 or null", "description": "Short legible description or null" } ] }
  ],
  "warnings": ["any blurry or missing details"]
}
Rules: Transcribe ONLY details actually visible in the image. If the image is a menu or specials board, transcribe all legible items into "sections" (otherwise use []). Never invent dates, prices, addresses, or websites.`;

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
            maxOutputTokens: 4096,
            temperature: 0.1,
            thinkingConfig: { thinkingLevel: "LOW" },
          },
        }),
      }
    );
    if (!resp.ok) {
      if (resp.status === 429) return json({ error: "Scan-to-Read is busy right now. Please try again in a minute or fill in the form manually." }, 429, req);
      return json({ error: "Could not read photo right now. You can still fill in the form manually." }, 502, req);
    }
    data = await resp.json();
  } catch {
    return json({ error: "Could not connect to Scan-to-Read right now. You can still fill in the form manually." }, 502, req);
  }

  const candidate = data?.candidates?.[0];
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const text = parts.filter((p: any) => !p?.thought).map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("\n").trim();
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return json({ error: "Could not read text clearly from that photo. Try a sharper photo or fill in the form manually." }, 500, req);

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return json({ ok: true, target_kind: targetKind, extracted: parsed }, 200, req);
  } catch {
    return json({ error: "Could not parse photo text cleanly. Please fill in the form manually." }, 500, req);
  }
});
