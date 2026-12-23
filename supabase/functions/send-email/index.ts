import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const _supaUrl = Deno.env.get('SUPABASE_URL') || '';
const _inferredDomain = _supaUrl.includes('dtyyptbqbwvwxvtexenr')
  ? 'welcomegeorgina.ca'
  : _supaUrl.includes('cyxomkhydsmttefanalx')
  ? 'welcomeeg.ca'
  : 'welcomenewmarket.ca';
const SITE_DOMAIN = (Deno.env.get('SITE_DOMAIN') || _inferredDomain).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
const SITE_NAME = (Deno.env.get('SITE_NAME') || (/welcomeeg\.ca/i.test(SITE_DOMAIN) ? 'Welcome East Gwillimbury' : /welcomenewmarket\.ca/i.test(SITE_DOMAIN) ? 'Welcome Newmarket' : 'Welcome Georgina')).trim();
const ADMIN_EMAIL = (Deno.env.get('ADMIN_ALERT_EMAIL') || `contact@${SITE_DOMAIN}`).trim();
const SENDER_EMAIL = (Deno.env.get('SENDER_EMAIL') || `no-reply@${SITE_DOMAIN}`).trim();
const DEFAULT_SUPABASE_URL = 'https://YOUR_SUPABASE_PROJECT_REF.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';

async function fetchLatestNewsletterHtml(edition: string, token: string): Promise<{ subject: string; html: string }> {
  const sbUrl = (Deno.env.get('SUPABASE_URL') || DEFAULT_SUPABASE_URL).replace(/\/$/, '');
  const sbKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || DEFAULT_SUPABASE_ANON_KEY;
  const targetEdition = edition === 'vendor' ? 'vendor' : 'reader';

  try {
    const resp = await fetch(
      `${sbUrl}/rest/v1/newsletter_editions?select=edition,subject,html_content&edition=eq.${targetEdition}&limit=1`,
      {
        headers: {
          'apikey': sbKey,
          'Authorization': `Bearer ${sbKey}`,
        },
      }
    );
    if (resp.ok) {
      const rows = await resp.json();
      if (Array.isArray(rows) && rows.length > 0 && rows[0].html_content) {
        const rawHtml = String(rows[0].html_content)
          .replace(/\{\{UNSUBSCRIBE_TOKEN\}\}/g, encodeURIComponent(token || ''))
          .replace(/href="\/go\.html/g, `href="${SITE_ORIGIN}/news/go.html`)
          .replace(/href="\/portal\.html/g, `href="${SITE_ORIGIN}/news/portal.html`)
          .replace(/href="\/unsubscribe\.html/g, `href="${SITE_ORIGIN}/news/unsubscribe.html`)
          .replace(/u=%2Fportal\.html/g, `u=${encodeURIComponent(`${SITE_ORIGIN}/news/portal.html`)}`);
        return {
          subject: String(rows[0].subject || `${SITE_NAME} • Latest Community Edition`),
          html: rawHtml,
        };
      }
    }
  } catch (e) {
    console.error('Failed to fetch latest newsletter edition:', e);
  }

  return {
    subject: `${SITE_NAME} • Community News & Local Events`,
    html: '',
  };
}

// Escape HTML entities to prevent XSS / HTML injection in emails
function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 254;
}

// ----------------------------------------------------------------------------
// Added 2026-11-13: submission email verification + caller checks
// ----------------------------------------------------------------------------
const SITE_ORIGIN = `https://${SITE_DOMAIN}`;
const SITE_MUNICIPALITY = /welcomeeg\.ca/i.test(SITE_DOMAIN) ? 'East Gwillimbury' : /welcomenewmarket\.ca/i.test(SITE_DOMAIN) ? 'Newmarket' : 'Georgina';
const SITE_LOGO_URL = /welcomeeg\.ca/i.test(SITE_DOMAIN)
  ? `${SITE_ORIGIN}/welcomeeg-logo-header.png`
  : /welcomenewmarket\.ca/i.test(SITE_DOMAIN)
  ? `${SITE_ORIGIN}/welcomenewmarket-logo-header.png`
  : `${SITE_ORIGIN}/welcomegeorgina-logo-header.png`;
const JUNK_SPAM_NOTE = `<p style="margin: 12px 0 0 0; font-size: 12px; color: #64748b;">Didn't see an email? Please check your junk or spam folder, or contact <a href="mailto:${ADMIN_EMAIL}" style="color: #0284c7;">${ADMIN_EMAIL}</a>.</p>`;
const ALLOWED_ORIGINS = new Set([
  `https://${SITE_DOMAIN}`,
  `https://www.${SITE_DOMAIN}`,
  'https://welcomegeorgina.ca',
  'https://www.welcomegeorgina.ca',
  'https://welcomeeg.ca',
  'https://www.welcomeeg.ca',
  'https://welcomenewmarket.ca',
  'https://www.welcomenewmarket.ca',
  'https://welcomenorthhuron.ca',
  'https://www.welcomenorthhuron.ca',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);
const VERIFY_TTL_HOURS = 48;

const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;

async function hmacConfirmSig(token: string, expMs: number): Promise<string> {
  const secret = Deno.env.get('CM_TOKEN_SECRET') || serviceKey();
  if (!secret) throw new Error('Token signing secret not configured');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(`${token}:${expMs}`));
  return Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function corsOriginFor(req?: Request): string {
  const origin = req?.headers.get('origin') || '';
  return ALLOWED_ORIGINS.has(origin) ? origin : SITE_ORIGIN;
}

function json(body: unknown, status = 200, origin = SITE_ORIGIN): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' },
    status,
  });
}

function sbUrl(): string {
  return (Deno.env.get('SUPABASE_URL') || DEFAULT_SUPABASE_URL).replace(/\/$/, '');
}
function serviceKey(): string {
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
function anonKey(): string {
  return Deno.env.get('SUPABASE_ANON_KEY') || DEFAULT_SUPABASE_ANON_KEY;
}

// Links placed in emails must point back to this site; anything else uses the fallback.
function safeSiteUrl(candidate: unknown, fallback: string): string {
  const raw = typeof candidate === 'string' ? candidate.trim() : '';
  return raw.startsWith(SITE_ORIGIN + '/') ? raw : fallback;
}

// REST / Auth-admin call as the service role (bypasses RLS). Throws on failure.
async function adminRest(path: string, init: RequestInit = {}): Promise<any> {
  const key = serviceKey();
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not available to this function');
  const headers: Record<string, string> = {
    'apikey': key,
    'Authorization': `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  const resp = await fetch(`${sbUrl()}${path}`, { ...init, headers });
  const text = await resp.text();
  if (!resp.ok) throw new Error(`Supabase ${resp.status} on ${path.split('?')[0]}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

// One-click unsubscribe (CASL): every unsubscribe link that has no real token (an "?email=" link,
// an empty token or "manage") gets the recipient's own token from wg_unsubscribe_tokens_for
// (migration 20261206). Links that already carry a token are left alone. If the lookup fails the
// email still goes out; the unsubscribe page then tells the reader how to contact us.
const UNSUB_LINK = /(unsubscribe\.html)\?(?:email=[^"'<\s]*|token=(?:manage)?(?=["'<\s&]))/g;
async function signUnsubscribeLinks(toEmail: string, html: string, issue = issueUnsubscribeToken): Promise<string> {
  if (!html || !UNSUB_LINK.test(html)) return html;
  UNSUB_LINK.lastIndex = 0;
  let token = '';
  try {
    token = await issue(toEmail);
  } catch (e) {
    console.warn('Unsubscribe token lookup failed:', e);
  }
  if (!token) return html;
  return html.replace(UNSUB_LINK, `$1?token=${encodeURIComponent(token)}`);
}
async function issueUnsubscribeToken(email: string): Promise<string> {
  const key = String(email || '').trim().toLowerCase();
  const map = await adminRest('/rest/v1/rpc/wg_unsubscribe_tokens_for', {
    method: 'POST',
    body: JSON.stringify({ emails_input: [key] }),
  });
  return map && typeof map === 'object' ? String(map[key] || '') : '';
}

// Who is calling: the service key, a signed-in staff member, a signed-in visitor, or nobody.
async function getCaller(req: Request): Promise<{ service: boolean; staff: boolean; admin: boolean; superAdmin: boolean; role: string; email: string; userId: string }> {
  const out = { service: false, staff: false, admin: false, superAdmin: false, role: '', email: '', userId: '' };
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return out;
  const svc = serviceKey();
  if (svc && constantTimeEqual(token, svc)) {
    out.service = true;
    out.staff = true;
    out.admin = true;
    out.superAdmin = true;
    out.role = 'service_role';
    return out;
  }
  if (token === anonKey()) return out;
  try {
    const resp = await fetch(`${sbUrl()}/auth/v1/user`, {
      headers: { 'apikey': anonKey(), 'Authorization': `Bearer ${token}` },
    });
    if (!resp.ok) return out;
    const user = await resp.json();
    out.email = String(user?.email || '').trim().toLowerCase();
    out.userId = String(user?.id || '');
    if (out.userId && svc) {
      const STAFF_ROLES = new Set(['super_admin', 'second_admin', 'admin', 'content_admin', 'editorial', 'staff', 'sales_rep']);
      const ADMIN_ROLES = new Set(['super_admin', 'second_admin', 'admin']);
      const rows = await adminRest(`/rest/v1/user_profiles?select=id,role,invite_accepted_at,invite_expires_at&id=eq.${encodeURIComponent(out.userId)}&active=is.true&limit=1`);
      const prof = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      const expiredUnaccepted = Boolean(prof && !prof.invite_accepted_at && prof.invite_expires_at && Date.parse(prof.invite_expires_at) < Date.now());
      const r = prof && !expiredUnaccepted ? String(prof.role || '').toLowerCase().trim() : '';
      out.role = r;
      out.staff = STAFF_ROLES.has(r);
      out.admin = ADMIN_ROLES.has(r);
      out.superAdmin = r === 'super_admin';
    }
  } catch (e) {
    console.warn('Caller lookup failed:', e);
  }
  return out;
}

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// One-time Supabase magic link that signs the submitter in and lands on redirectTo.
// If Auth refuses (e.g. sign-ups disabled), the plain landing URL still verifies the listing.
async function magicLinkFor(email: string, redirectTo: string): Promise<string> {
  try {
    const data = await adminRest('/auth/v1/admin/generate_link', {
      method: 'POST',
      body: JSON.stringify({ type: 'magiclink', email, options: { redirect_to: redirectTo } }),
    });
    if (data && typeof data.action_link === 'string' && data.action_link.startsWith('https://')) {
      return data.action_link;
    }
  } catch (e) {
    console.warn('generate_link failed, falling back to plain link:', e);
  }
  return redirectTo;
}

function listingTypeLabel(row: any): string {
  const cat = String(row?.category || '').toLowerCase().trim();
  if (['dining', 'restaurant', 'food_and_drink', 'dining_deals'].includes(cat)) return 'Dining';
  if (['sales', 'sale', 'sales_deal'].includes(cat) || String(row?.title || '').startsWith('[Sale]')) return 'Sale';
  return 'Event';
}

async function loadListing(filter: string): Promise<any | null> {
  const rows = await adminRest(`/rest/v1/vendor_events?select=*&${filter}&limit=1`);
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

// The submit forms also sign the submitter up for the newsletter; a verified
// email counts as their confirmation. Never re-activates an unsubscribed address.
async function activateSubscriber(row: any): Promise<void> {
  const email = String(row?.submitter_email || '').trim().toLowerCase();
  if (!isValidEmail(email)) return;
  const firstName = String(row?.contact_name || '').trim().split(/\s+/)[0] || '';
  const now = new Date().toISOString();
  try {
    const rows = await adminRest(`/rest/v1/newsletter_subscribers?select=id,status&email=eq.${encodeURIComponent(email)}&limit=1`);
    const existing = Array.isArray(rows) && rows.length ? rows[0] : null;
    if (!existing) {
      await adminRest('/rest/v1/newsletter_subscribers', {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ email, first_name: firstName, audience_type: 'both', status: 'active', confirmed_at: now }),
      });
    } else if (existing.status === 'pending') {
      await adminRest(`/rest/v1/newsletter_subscribers?id=eq.${existing.id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ status: 'active', confirmed_at: now }),
      });
    }
  } catch (e) {
    console.warn('Subscriber activation skipped:', e);
  }
}

function buildVerificationEmail(row: any, link: string): { subject: string; html: string } {
  const type = listingTypeLabel(row);
  const cap = (v: unknown, n: number) => String(v || '').slice(0, n);
  const name = escapeHtml(cap(row.contact_name, 80) || 'Community Partner');
  const title = escapeHtml(cap(row.title, 120) || 'Community Listing');
  const email = String(row.submitter_email || '').trim().toLowerCase();
  const org = escapeHtml(cap(row.business_name, 100));
  const date = escapeHtml(cap(row.event_date_label, 120) || 'Upcoming');
  const loc = escapeHtml(cap(row.location, 160) || `${SITE_MUNICIPALITY}, ON`);
  const safeLink = escapeHtml(link);
  const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(email)}`;
  const subject = `${SITE_NAME}: confirm your email to complete your ${type} submission`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
      <div style="text-align: center; margin-bottom: 24px;">
        <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
      </div>
      <div style="text-align: center; margin-bottom: 20px;">
        <span style="display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 6px 14px; border-radius: 9999px; border: 1px solid #fcd34d;">
          One more step: confirm your email
        </span>
      </div>
      <h1 style="color: #00008b; text-align: center; font-size: 24px; font-weight: 900; margin: 0 0 16px 0;">Thank you, ${name}!</h1>
      <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 24px; text-align: center;">
        Your <strong>${type}</strong> submission <strong>${title}</strong> is saved but <strong>not yet complete</strong>.
        Click the button below to confirm your email address (<strong>${escapeHtml(email)}</strong>). That completes your submission,
        sends it to our editorial team for review, and signs you in to your submitter dashboard.
      </p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="${safeLink}" style="background-color: #00008b; color: #ffffff; padding: 14px 34px; text-decoration: none; border-radius: 12px; font-weight: 800; font-size: 16px; display: inline-block;">
          &#10003; Confirm my email &amp; complete my submission
        </a>
      </div>
      <p style="margin: 0 0 24px 0; font-size: 12px; color: #64748b; text-align: center; line-height: 1.5;">
        Or copy and paste this link into your browser:<br>
        <a href="${safeLink}" style="color: #0284c7; word-break: break-all;">${safeLink}</a><br>
        This link works once and expires in ${VERIFY_TTL_HOURS} hours. Once confirmed, our editorial team typically reviews listings within 1 business day.${JUNK_SPAM_NOTE}
      </p>
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0; text-align: left;">
        <h3 style="color: #0f172a; margin: 0 0 12px 0; font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Submission summary</h3>
        <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Title:</b> ${title}</p>
        ${org ? `<p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Organization / Business:</b> ${org}</p>` : ''}
        <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Date &amp; Schedule:</b> ${date}</p>
        <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Location:</b> ${loc}</p>
      </div>
      <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 28px 0 20px 0;" />
      <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 8px 0;">You received this message because this address was used to submit a community listing on ${SITE_NAME}. If that wasn't you, simply ignore this email.</p>
        <p style="margin: 0;">${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada<br>
          <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">Unsubscribe</a></p>
      </div>
    </div>
  `;
  return { subject, html };
}

// ----------------------------------------------------------------------------
// Added 2026-11-15: Welcome Hamper (new residents, digital coupons)
// ----------------------------------------------------------------------------
const HAMPER_STATUS_LABEL: Record<string, string> = {
  unverified: 'Waiting for email confirmation',
  review: 'Received: staff are checking your proof of residence',
  approved: 'Approved: you are on the Spring 2027 waitlist',
  declined: 'Not approved',
};

async function loadHamperApplication(filter: string): Promise<any | null> {
  const rows = await adminRest(`/rest/v1/hamper_applications?select=*&${filter}&limit=1`);
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function hamperEmail(badge: string, heading: string, bodyHtml: string, email: string): string {
  const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(email)}`;
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
      </div>
      <div style="text-align: center; margin-bottom: 20px;">
        <span style="display: inline-block; background-color: #ecfdf5; color: #065f46; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 6px 14px; border-radius: 9999px; border: 1px solid #6ee7b7;">${escapeHtml(badge)}</span>
      </div>
      <h1 style="color: #00008b; text-align: center; font-size: 24px; font-weight: 900; margin: 0 0 16px 0;">${escapeHtml(heading)}</h1>
      <div style="color: #334155; font-size: 16px; line-height: 1.6;">${bodyHtml}</div>
      <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 28px 0 20px 0;" />
      <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 8px 0;">You received this message because this address was used to apply for the ${SITE_NAME} Welcome Hamper. If that wasn't you, simply ignore this email.</p>
        <p style="margin: 0;">${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada<br>
          <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">Unsubscribe</a></p>
      </div>
    </div>`;
}

function hamperButton(href: string, label: string): string {
  const safe = escapeHtml(href);
  return `<div style="text-align: center; margin: 28px 0;">
      <a href="${safe}" style="background-color: #00008b; color: #ffffff; padding: 14px 34px; text-decoration: none; border-radius: 12px; font-weight: 800; font-size: 16px; display: inline-block;">${label}</a>
    </div>
    <p style="margin: 0 0 16px 0; font-size: 12px; color: #64748b; text-align: center; line-height: 1.5;">
      Or copy and paste this link into your browser:<br>
      <a href="${safe}" style="color: #0284c7; word-break: break-all;">${safe}</a>
    </p>`;
}

// Newsletter opt-in on the hamper form: a confirmed email counts as confirmation.
// Never re-activates an unsubscribed address.
async function activateHamperSubscriber(app: any): Promise<void> {
  const email = String(app?.email || '').trim().toLowerCase();
  if (!app?.newsletter_opt_in || !isValidEmail(email)) return;
  const now = new Date().toISOString();
  try {
    const rows = await adminRest(`/rest/v1/newsletter_subscribers?select=id,status&email=eq.${encodeURIComponent(email)}&limit=1`);
    const existing = Array.isArray(rows) && rows.length ? rows[0] : null;
    if (!existing) {
      await adminRest('/rest/v1/newsletter_subscribers', {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({
          email, first_name: String(app.first_name || ''), last_name: String(app.last_name || ''),
          audience_type: 'reader', community_area: String(app.community || SITE_MUNICIPALITY),
          status: 'active', confirmed_at: now, source: 'hamper_form',
        }),
      });
    } else if (existing.status === 'pending') {
      await adminRest(`/rest/v1/newsletter_subscribers?id=eq.${existing.id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ status: 'active', confirmed_at: now }),
      });
    }
  } catch (e) {
    console.warn('Hamper subscriber activation skipped:', e);
  }
}

serve(async (req) => {
  const reqOrigin = corsOriginFor(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': reqOrigin,
        'Vary': 'Origin',
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
      }
    });
  }

  const respond = (body: unknown, status = 200) => json(body, status, reqOrigin);

  try {
    let payload: any;
    try {
      payload = await req.json();
    } catch {
      return respond({ error: 'Invalid JSON payload' }, 400);
    }
    const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
    if (!BREVO_API_KEY) {
      throw new Error("Missing BREVO_API_KEY environment variable");
    }

    const sender = {
      name: SITE_NAME,
      email: SENDER_EMAIL
    };

    // For steps that already saved their change: log a failed email instead of failing the request.
    const trySend = async (toEmail: string, subj: string, htmlBody: string): Promise<boolean> => {
      try {
        await sendEmail(toEmail, subj, htmlBody);
        return true;
      } catch (e) {
        console.error(`Email to ${toEmail === ADMIN_EMAIL ? 'staff' : 'user'} failed:`, e);
        return false;
      }
    };

    const sendEmail = async (toEmail: string, subj: string, htmlBody: string, replyToEmail?: string) => {
      const cleanSubj = String(subj || '').replace(/[\r\n]+/g, ' ').trim();
      htmlBody = await signUnsubscribeLinks(toEmail, htmlBody);
      const replyTo = replyToEmail && isValidEmail(replyToEmail)
        ? { email: replyToEmail.trim() }
        : { email: ADMIN_EMAIL, name: SITE_NAME };
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'api-key': BREVO_API_KEY,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          sender: sender,
          replyTo,
          to: [{ email: toEmail }],
          subject: cleanSubj,
          htmlContent: htmlBody
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Brevo Error: ${errorText}`);
      }
      return await response.json();
    };

    let toUser = '';
    let subject = '';
    let bodyUser = '';
    let bodyAdmin = '';
    let adminSubject = '';
    let verifiedListing: { id: string; title: string; email: string; type: string } | null = null;

    const caller = await getCaller(req);

    // ---- Limit for emails anyone can trigger ---------------------------------------------
    // public.wg_email_rate_allow (migration 20261201) decides in one step: at most `perInbox`
    // per inbox per hour (Gmail dots and "+tags" count as the same inbox) and an overall hourly
    // cap. Staff are not limited. Fails closed if the rate-limit check errors.
    const rateAllowed = async (recipient: string, type: string, perInbox = 3): Promise<boolean> => {
      if (caller.staff) return true;
      try {
        const ok = await adminRest('/rest/v1/rpc/wg_email_rate_allow', {
          method: 'POST',
          body: JSON.stringify({ recipient_input: recipient, form_type_input: type, per_recipient: perInbox }),
        });
        return ok !== false;
      } catch (rateErr) {
        console.warn('wg_email_rate_allow unavailable, failing closed:', rateErr);
        return false;
      }
    };
    const TOO_MANY = 'Too many emails were requested for this address. Please try again in an hour.';

    // 2026-11-16: the latest edition is no longer emailed on sign-up or on request (it used
    // too many sending credits). New subscribers get the next scheduled edition instead.
    if (['newsletter_confirmed', 'newsletter_resend'].includes(String(payload.formType))) {
      return json({ success: true, skipped: 'The latest edition is no longer emailed on sign-up.' });
    }

    if (['newsletter_signup', 'newsletter_confirmed', 'newsletter_resend'].includes(String(payload.formType)) && payload.record) {
      const recipient = String(payload.record.email || '').trim().toLowerCase();
      if (!isValidEmail(recipient)) return json({ error: 'Invalid email address' }, 400);
      if (payload.formType !== 'newsletter_signup' && !caller.staff) {
        // The latest edition is only re-sent to someone who is an active subscriber
        const subs = await adminRest(`/rest/v1/newsletter_subscribers?select=status&email=eq.${encodeURIComponent(recipient)}&limit=1`);
        if (!Array.isArray(subs) || !subs.length || subs[0].status !== 'active') {
          return json({ error: 'This address is not an active subscriber.' }, 403);
        }
      }
      if (!caller.staff && !(await rateAllowed(recipient, String(payload.formType)))) return json({ error: TOO_MANY }, 429);
    }

    // ---- Bug Reports / Listing Corrections / Contact (Brevo, aligned with site domain) ----
    if (payload.formType === 'bug_report' && payload.record) {
      const r = payload.record;
      // Honeypot check: bots filling hidden `website` field get silent 200
      if (r.website && String(r.website).trim() !== '') {
        return respond({ success: true, delivered: true });
      }
      const message = String(r.message || '').replace(/\0/g, '').trim().slice(0, 5000);
      if (message.length < 10) {
        return respond({ error: 'Please describe the issue (at least 10 characters).' }, 400);
      }
      if (!caller.staff && !(await rateAllowed(ADMIN_EMAIL, 'bug_report', 30))) {
        return respond({ error: TOO_MANY }, 429);
      }

      const cleanLine = (val: unknown, max: number) =>
        String(val || '').replace(/[\x00-\x1F\x7F]+/g, ' ').trim().slice(0, max);

      const reportType = cleanLine(r.report_type || 'bug_report', 40);
      const name = cleanLine(r.name, 80) || 'Community Resident';
      const rawEmail = cleanLine(r.email, 254).toLowerCase();
      const submitterEmail = isValidEmail(rawEmail) ? rawEmail : '';
      const pageUrl = cleanLine(r.page_url, 300) || SITE_ORIGIN;
      const listingInfo = cleanLine(r.listing_info, 200);
      const submittedAt = new Date().toISOString();

      let subj = `[${SITE_NAME} Bug Report] from ${name}`;
      let heading = 'New Bug Report';
      if (reportType === 'listing_correction') {
        subj = `[${SITE_NAME} Listing Update] ${listingInfo || `Notice from ${name}`}`;
        heading = 'Listing Correction / Update Notice';
      } else if (reportType === 'contact_us') {
        subj = `[${SITE_NAME} Contact Us] from ${name}`;
        heading = 'New Contact Us Message';
      }

      const pageUrlHtml = /^https?:\/\//i.test(pageUrl)
        ? `<a href="${escapeHtml(pageUrl)}" style="color: #0284c7;">${escapeHtml(pageUrl)}</a>`
        : escapeHtml(pageUrl);

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px; background-color: #ffffff;">
          <div style="text-align: center; padding-bottom: 16px; margin-bottom: 18px; border-bottom: 1px solid #e2e8f0;">
            <a href="${SITE_ORIGIN}/" style="text-decoration: none; display: inline-block;">
              <img src="${SITE_LOGO_URL}" alt="${escapeHtml(SITE_NAME)}" style="max-width: 240px; height: auto; border: 0;" />
            </a>
          </div>
          <h2 style="color: #00008b; margin: 0 0 16px 0; font-size: 20px;">${escapeHtml(heading)}</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 14px;">
            <tr><td style="padding: 6px 0; color: #64748b; width: 130px;"><strong>Submitted By:</strong></td><td style="padding: 6px 0; color: #0f172a;">${escapeHtml(name)}</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;"><strong>Email:</strong></td><td style="padding: 6px 0; color: #0f172a;">${submitterEmail ? `<a href="mailto:${escapeHtml(submitterEmail)}" style="color: #0284c7;">${escapeHtml(submitterEmail)}</a>` : '(not provided)'}</td></tr>
            ${listingInfo ? `<tr><td style="padding: 6px 0; color: #64748b;"><strong>Listing / Topic:</strong></td><td style="padding: 6px 0; color: #0f172a;">${escapeHtml(listingInfo)}</td></tr>` : ''}
            <tr><td style="padding: 6px 0; color: #64748b;"><strong>Page URL:</strong></td><td style="padding: 6px 0; color: #0f172a; word-break: break-all;">${pageUrlHtml}</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;"><strong>Submitted At:</strong></td><td style="padding: 6px 0; color: #0f172a;">${escapeHtml(submittedAt)}</td></tr>
          </table>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px;">
            <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; margin-bottom: 8px;">Details</div>
            <pre style="white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 14px; line-height: 1.6; color: #0f172a; margin: 0;">${escapeHtml(message)}</pre>
          </div>
        </div>
      `;

      const result = await sendEmail(ADMIN_EMAIL, subj, html, submitterEmail || undefined);
      return respond({ success: true, delivered: true, recipient: ADMIN_EMAIL, result });
    }

    if (payload.action === 'confirm_newsletter') {
      const tok = String(payload.token || '').trim();
      const expNum = Number(payload.exp || 0);
      const sig = String(payload.sig || '').trim().toLowerCase();
      if (!tok || !expNum || !sig) {
        return json({ error: 'Invalid or incomplete confirmation link.' }, 400, corsOriginFor(req));
      }
      const expected = await hmacConfirmSig(tok, expNum);
      if (!constantTimeEqual(sig, expected)) {
        return json({ error: 'Invalid confirmation signature.' }, 403, corsOriginFor(req));
      }
      if (Date.now() > expNum) {
        return json({ error: 'This confirmation link has expired (links are valid for 24 hours). Please subscribe again or ask an admin to resend your confirmation.' }, 410, corsOriginFor(req));
      }
      const rpcData = await adminRest('/rest/v1/rpc/confirm_newsletter_subscriber', {
        method: 'POST',
        body: JSON.stringify({ token_input: tok }),
      });
      return json(rpcData || { confirmed: false }, 200, corsOriginFor(req));
    }

    // ---- Submission verification (added 2026-11-13) ------------------------
    // Step 1: a listing was saved as 'pending_verification'; email its owner a one-time link.
    if (payload.formType === 'submission_verify_request' && payload.record) {
      const id = String(payload.record.id || '').trim();
      const email = String(payload.record.email || '').trim().toLowerCase();
      if (!/^[0-9a-f-]{36}$/i.test(id) || !isValidEmail(email)) return json({ error: 'Invalid request' }, 400);
      const row = await loadListing(`id=eq.${encodeURIComponent(id)}`);
      if (!row || String(row.submitter_email || '').trim().toLowerCase() !== email) return json({ error: 'Submission not found' }, 404);
      if (row.status !== 'pending_verification') return json({ error: 'This submission is already verified' }, 409);
      const sentAt = row.verify_sent_at ? Date.parse(row.verify_sent_at) : 0;
      if (sentAt && Date.now() - sentAt < 60_000 && !caller.staff) {
        return json({ error: 'A confirmation email was just sent. Please wait a minute before requesting another.' }, 429);
      }
      if (!(await rateAllowed(email, 'submission_verify_request'))) return json({ error: TOO_MANY }, 429);
      const token = randomToken();
      const expires = new Date(Date.now() + VERIFY_TTL_HOURS * 3600 * 1000).toISOString();
      await adminRest(`/rest/v1/vendor_events?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ verify_token: token, verify_token_expires_at: expires, verify_sent_at: new Date().toISOString() }),
      });
      const landing = `${SITE_ORIGIN}/my-submissions?verify=1&token=${encodeURIComponent(token)}`;
      const link = await magicLinkFor(email, landing);
      const mail = buildVerificationEmail(row, link);
      const result = await sendEmail(email, mail.subject, mail.html);
      return json({ success: true, result });
    }

    // Step 2: the link was used. Mark the listing verified, then send the receipt + staff alert
    // by falling through to the 'submission_received' template below.
    if (payload.formType === 'submission_verify' && payload.record) {
      const token = String(payload.record.token || '').trim();
      if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: 'This link is not valid.' }, 400);
      const row = await loadListing(`verify_token=eq.${token}`);
      if (!row) return json({ error: 'This link is not valid or has already been used.' }, 404);
      if (row.status !== 'pending_verification') return json({ error: 'This submission is already verified.' }, 409);
      if (row.verify_token_expires_at && Date.parse(row.verify_token_expires_at) < Date.now()) {
        return json({ error: 'This link has expired. Please request a new confirmation email.' }, 410);
      }
      await adminRest(`/rest/v1/vendor_events?id=eq.${encodeURIComponent(row.id)}&status=eq.pending_verification`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ status: 'pending', verified_at: new Date().toISOString(), verify_token: null, verify_token_expires_at: null }),
      });
      await activateSubscriber(row);
      verifiedListing = { id: row.id, title: row.title || '', email: String(row.submitter_email || '').toLowerCase(), type: listingTypeLabel(row) };
      payload = { formType: 'submission_received', record: { ...row, contact_email: row.submitter_email, type: verifiedListing.type } };
    }

    // Signed-in submitter whose session email matches the listing: no email step needed,
    // but staff must still be told. Only the owner of that email can trigger this.
    if (payload.formType === 'submission_notify' && payload.record) {
      const id = String(payload.record.id || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Invalid request' }, 400);
      const row = await loadListing(`id=eq.${encodeURIComponent(id)}`);
      if (!row || !caller.email || caller.email !== String(row.submitter_email || '').trim().toLowerCase()) {
        return json({ error: 'Not authorized' }, 403);
      }
      if (row.status !== 'pending' || row.verified_at) return json({ error: 'Already notified' }, 409);
      if (!(await rateAllowed(caller.email, 'submission_notify', 10))) return json({ error: 'Too many submissions in the last hour. Please try again later.' }, 429);
      await adminRest(`/rest/v1/vendor_events?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ verified_at: new Date().toISOString() }),
      });
      verifiedListing = { id: row.id, title: row.title || '', email: caller.email, type: listingTypeLabel(row) };
      payload = { formType: 'submission_received', record: { ...row, contact_email: row.submitter_email, type: verifiedListing.type } };
    }

    // Branded single-email magic sign-in link (replaces Supabase's generic "Confirm your email address" email)
    if (payload.formType === 'login_magic_link' && payload.record) {
      const reqOrigin = corsOriginFor(req);
      const email = String(payload.record.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) return json({ error: 'Please enter a valid email address.' }, 400, reqOrigin);
      if (!(await rateAllowed(email, 'login_magic_link', 5))) return json({ error: TOO_MANY }, 429, reqOrigin);
      const rawRedirect = String(payload.record.redirectTo || '/my-submissions').trim();
      const ALLOWED_MAGIC_REDIRECT_PREFIXES = [
        '/my-submissions',
        '/discovery',
        '/directory',
        '/business',
        '/hamper/wallet.html',
        '/wallet',
        '/staff/login.html',
        '/staff/admin-approvals.html',
        '/staff/businesses.html',
        '/submission',
      ];
      const redirectBase = rawRedirect.split('?')[0].split('#')[0];
      const safePath = (
        rawRedirect.startsWith('/') &&
        !rawRedirect.startsWith('//') &&
        !rawRedirect.includes('\\') &&
        !rawRedirect.includes('..') &&
        ALLOWED_MAGIC_REDIRECT_PREFIXES.some((p) => redirectBase === p || redirectBase.startsWith(p + '/'))
      ) ? rawRedirect : '/my-submissions';
      const landing = `${SITE_ORIGIN}${safePath}`;
      const link = await magicLinkFor(email, landing);
      if (!link || link === landing) {
        return json({ error: 'Unable to generate a sign-in link right now. Please try again.' }, 500, reqOrigin);
      }
      const subject = `Sign in to ${SITE_NAME}`;
      const html = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#111827;background:#f9fafb;padding:24px;">
        <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:28px;">
          <h2 style="margin:0 0 12px;color:#0f172a;">Sign in to ${escapeHtml(SITE_NAME)}</h2>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#374151;">Click the button below to sign in to your ${escapeHtml(SITE_NAME)} account and manage your listings, newsletter preferences, and advertising.</p>
          <p style="margin:0 0 20px;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#00008b;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px;">Sign In Now &rarr;</a></p>
          <p style="margin:0 0 12px;font-size:12px;color:#6b7280;">Button not working? Copy and paste this link into your browser:<br><span style="word-break:break-all;color:#374151;">${escapeHtml(link)}</span></p>
          ${JUNK_SPAM_NOTE}
          <p style="margin:0;font-size:12px;color:#6b7280;">This link expires in 1 hour and can only be used once. If you didn&rsquo;t request this email, you can safely ignore it.</p>
        </div></body></html>`;
      const result = await sendEmail(email, subject, html);
      return json({ success: true, result }, 200, reqOrigin);
    }

    // ---- Welcome Hamper (added 2026-11-15) ---------------------------------
    // Step 1: an application was saved as 'unverified'; email the applicant a one-time link.
    if (payload.formType === 'business_claim_verify' && payload.record) {
      const id = String(payload.record.id || '').trim();
      const email = String(payload.record.email || '').trim().toLowerCase();
      if (!/^[0-9a-f-]{36}$/i.test(id) || !isValidEmail(email)) return json({ error: 'Invalid request' }, 400);
      const claimRes = await adminRest(`/rest/v1/business_claims?id=eq.${encodeURIComponent(id)}&limit=1`);
      const claims = Array.isArray(claimRes) ? claimRes : [];
      const claim = claims[0];
      if (!claim || String(claim.claimant_email || '').trim().toLowerCase() !== email) {
        return json({ error: 'Claim not found' }, 404);
      }
      if (claim.status !== 'pending_verification') {
        return respond({ error: 'This claim is already verified' }, 409);
      }
      if (!claim.verify_token || (claim.verify_token_expires_at && Date.parse(claim.verify_token_expires_at) < Date.now())) {
        return respond({ error: 'This claim confirmation link has expired. Please submit a new claim.' }, 410);
      }
      const sentAt = claim.verify_sent_at ? Date.parse(claim.verify_sent_at) : 0;
      const sentCount = Number(claim.verify_send_count || 0);
      if (!caller.staff && sentAt && Date.now() - sentAt < 120_000) {
        return json({ error: 'A confirmation email was just sent. Please wait 2 minutes before requesting another.' }, 429);
      }
      if (!caller.staff && sentCount >= 5) {
        return json({ error: TOO_MANY }, 429);
      }
      if (!(await rateAllowed(email, 'business_claim_verify'))) return json({ error: TOO_MANY }, 429);
      await adminRest(`/rest/v1/business_claims?id=eq.${encodeURIComponent(id)}&status=eq.pending_verification`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({
          verify_sent_at: new Date().toISOString(),
          verify_send_count: sentCount + 1,
        }),
      });
      const link = `${SITE_ORIGIN}/directory?claim_token=${encodeURIComponent(String(claim.verify_token || ''))}`;
      const body = `
        <p style="text-align: center; margin: 0 0 8px 0;">Hello ${escapeHtml(claim.claimant_name)},</p>
        <p style="text-align: center; margin: 0;">You requested to claim <strong>${escapeHtml(claim.business_name)}</strong> on ${SITE_NAME}. Click the button below to confirm your email address (<strong>${escapeHtml(email)}</strong>) and send your claim to our team for verification.</p>
        ${hamperButton(link, '&#10003; Confirm my email &amp; submit claim')}
        <p style="text-align: center; font-size: 12px; color: #64748b; margin: 0 0 8px 0;">This link works once and expires in 48 hours. Once approved, you can sign in anytime at <a href="${SITE_ORIGIN}/business/index.html" style="color:#00008b;font-weight:700;">${SITE_DOMAIN}/business/index.html</a> using your email.</p>
        <p style="text-align: center; font-size: 12px; color: #64748b; margin: 0;">If you did not request this, you can safely ignore this email.${JUNK_SPAM_NOTE}</p>`;
      const result = await sendEmail(email, `${SITE_NAME}: confirm your claim for ${claim.business_name}`,
        hamperEmail('Confirm your business claim', 'One more step', body, email));
      return json({ success: true, result });
    }

    // Admin-only: atomically provision auth.users for a first-time claimant, approve & link the claim,
    // and only then email their 1-click Business Portal sign-in link.
    if (payload.formType === 'business_claim_approve_account' && payload.record) {
      if (!caller.admin && !caller.service) return respond({ error: 'Admin access required.' }, 403);
      const claimId = String(payload.record.claimId || payload.record.id || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(claimId)) return respond({ error: 'Invalid claim ID.' }, 400);
      const claimRes = await adminRest(`/rest/v1/business_claims?id=eq.${encodeURIComponent(claimId)}&limit=1`);
      const claim = Array.isArray(claimRes) ? claimRes[0] : null;
      if (!claim || !isValidEmail(String(claim.claimant_email || '').trim().toLowerCase())) {
        return respond({ error: 'Claim not found.' }, 404);
      }
      if (!['pending', 'pending_verification'].includes(String(claim.status || '').toLowerCase())) {
        return respond({ error: 'Only pending claims can be approved.' }, 409);
      }
      const email = String(claim.claimant_email).trim().toLowerCase();
      // Never provision or issue a business-claim magic link for an existing staff/admin account.
      const staffMatch = await adminRest(`/rest/v1/user_profiles?select=id&email=ilike.${encodeURIComponent(email)}&limit=1`);
      if (Array.isArray(staffMatch) && staffMatch.length > 0) {
        return respond({ error: 'Staff email addresses cannot be auto-provisioned via business claim approval.' }, 409);
      }
      try {
        await adminRest('/auth/v1/admin/users', {
          method: 'POST',
          body: JSON.stringify({ email, email_confirm: true }),
        });
      } catch (createErr) {
        // Ignore if auth user already exists; wg_admin_decide_claim will verify linkage next.
        console.warn('business_claim_approve_account create user notice:', createErr);
      }
      // Execute wg_admin_decide_claim using the caller's JWT so Postgres is_admin() and audit reviewed_by apply.
      const callerAuthHeader = req.headers.get('authorization') || '';
      const decideResp = await fetch(`${sbUrl()}/rest/v1/rpc/wg_admin_decide_claim`, {
        method: 'POST',
        headers: {
          'apikey': anonKey(),
          'Authorization': callerAuthHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ claim_id_input: claimId, decision_input: 'approved' }),
      });
      const decideData = await decideResp.json().catch(() => null);
      if (!decideResp.ok || !decideData || decideData.success !== true) {
        return respond({ error: decideData?.error || decideData?.message || 'Failed to approve and link business claim.' }, 400);
      }
      const portalUrl = `${SITE_ORIGIN}/business/index.html`;
      const signInLink = await magicLinkFor(email, portalUrl);
      const body = `
        <p style="text-align: center; margin: 0 0 8px 0;">Hello ${escapeHtml(claim.claimant_name || 'Business Owner')},</p>
        <p style="text-align: center; margin: 0;">Great news! Your business claim for <strong>${escapeHtml(claim.business_name || 'your business')}</strong> on ${escapeHtml(SITE_NAME)} has been approved.</p>
        ${hamperButton(signInLink, 'Open My Business Portal &rarr;')}
        <p style="text-align: center; font-size: 13px; color: #334155; margin: 0 0 8px 0;">You can edit your business hours, description, photos, and menu, or post free Events, Dining Specials, and Sales anytime at <a href="${portalUrl}" style="color:#00008b;font-weight:700;">${escapeHtml(SITE_DOMAIN)}/business/index.html</a>.</p>
        <p style="text-align: center; font-size: 12px; color: #64748b; margin: 0;">This one-click sign-in link expires in 1 hour; after that, request a fresh 1-click Email Sign-In Link anytime on the Business Portal page.${JUNK_SPAM_NOTE}</p>`;
      let emailSent = false;
      try {
        await sendEmail(
          email,
          `${SITE_NAME}: Your claim for ${claim.business_name || 'your business'} is approved!`,
          hamperEmail('Business Claim Approved', 'Welcome to your Business Portal', body, email),
        );
        emailSent = true;
      } catch (mailErr) {
        console.warn('business_claim_approve_account email notice:', mailErr);
      }
      return respond({ success: true, approved: true, email, emailSent });
    }

    if (payload.formType === 'hamper_verify_request' && payload.record) {
      const id = String(payload.record.id || '').trim();
      const email = String(payload.record.email || '').trim().toLowerCase();
      if (!/^[0-9a-f-]{36}$/i.test(id) || !isValidEmail(email)) return json({ error: 'Invalid request' }, 400);
      const app = await loadHamperApplication(`id=eq.${encodeURIComponent(id)}`);
      if (!app || String(app.email || '').trim().toLowerCase() !== email) return json({ error: 'Application not found' }, 404);
      if (app.status !== 'unverified') return json({ error: 'This application is already confirmed' }, 409);
      // Limits per application (re-applying with the same email reuses the row, so these hold):
      // one email per 2 minutes and 5 in total, so the form can't be used to flood an inbox.
      const sentAt = app.verify_sent_at ? Date.parse(app.verify_sent_at) : 0;
      const sentCount = Number(app.verify_send_count || 0);
      if (!caller.staff && sentAt && Date.now() - sentAt < 120_000) {
        return json({ error: 'A confirmation email was just sent. Please wait 2 minutes before requesting another.' }, 429);
      }
      if (!caller.staff && sentCount >= 5) {
        return json({ error: `Too many confirmation emails have been sent for this application. Please email ${ADMIN_EMAIL} for help.` }, 429);
      }
      if (!(await rateAllowed(email, 'hamper_verify_request'))) return json({ error: TOO_MANY }, 429);
      const token = randomToken();
      const expires = new Date(Date.now() + VERIFY_TTL_HOURS * 3600 * 1000).toISOString();
      await adminRest(`/rest/v1/hamper_applications?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ verify_token: token, verify_token_expires_at: expires, verify_sent_at: new Date().toISOString(), verify_send_count: sentCount + 1 }),
      });
      const link = `${SITE_ORIGIN}/hamper/confirmed.html?token=${encodeURIComponent(token)}`;
      const body = `
        <p style="text-align: center; margin: 0 0 8px 0;">Thank you for applying for the <strong>Welcome Hamper</strong>, ${escapeHtml(app.first_name)}.</p>
        <p style="text-align: center; margin: 0;">Your application is saved but <strong>not yet complete</strong>. Click the button below to confirm your email address (<strong>${escapeHtml(email)}</strong>) and send your application to our team.</p>
        ${hamperButton(link, '&#10003; Confirm my email')}
        <p style="text-align: center; font-size: 12px; color: #64748b; margin: 0;">This link works once and expires in ${VERIFY_TTL_HOURS} hours. Once confirmed, our editorial team typically reviews listings within 1 business day.${JUNK_SPAM_NOTE}</p>`;
      const result = await sendEmail(email, `${SITE_NAME}: confirm your email to complete your Welcome Hamper application`,
        hamperEmail('One more step: confirm your email', 'Almost done!', body, email));
      return json({ success: true, result });
    }

    // Step 2: the link was used. Mark the application ready for staff review,
    // send the applicant a receipt and staff an alert.
    if (payload.formType === 'hamper_verify' && payload.record) {
      const token = String(payload.record.token || '').trim();
      if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: 'This link is not valid.' }, 400);
      const app = await loadHamperApplication(`verify_token=eq.${token}`);
      if (!app) return json({ error: 'This link is not valid or has already been used.' }, 404);
      if (app.status !== 'unverified') return json({ error: 'This application is already confirmed.' }, 409);
      if (app.verify_token_expires_at && Date.parse(app.verify_token_expires_at) < Date.now()) {
        return json({ error: 'This link has expired. Please apply again to receive a new confirmation email.' }, 410);
      }
      const now = new Date().toISOString();
      await adminRest(`/rest/v1/hamper_applications?id=eq.${encodeURIComponent(app.id)}&status=eq.unverified`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ status: 'review', verified_at: now, updated_at: now, verify_token: null, verify_token_expires_at: null }),
      });
      await activateHamperSubscriber(app);
      const email = String(app.email || '').trim().toLowerCase();
      const receipt = `
        <p style="text-align: center; margin: 0 0 12px 0;">Thanks, ${escapeHtml(app.first_name)}. Your email is confirmed and your Welcome Hamper application is with our team.</p>
        <p style="text-align: center; margin: 0 0 12px 0;">We check every proof of residence by hand and will email you when your application is approved. The program opens in <strong>Spring 2027</strong>; approved households receive their coupons then.</p>
        ${hamperButton(`${SITE_ORIGIN}/hamper/wallet.html`, 'Check my application')}`;
      await trySend(email, `${SITE_NAME}: your Welcome Hamper application is received`,
        hamperEmail('Application received', `Welcome to ${SITE_MUNICIPALITY}!`, receipt, email));
      const alert = `
        <p style="margin: 0 0 12px 0;">A new resident confirmed their Welcome Hamper application. Please check their proof of residence.</p>
        <p style="margin: 4px 0;"><b>Name:</b> ${escapeHtml(app.first_name)} ${escapeHtml(app.last_name)}</p>
        <p style="margin: 4px 0;"><b>Community:</b> ${escapeHtml(app.community)}</p>
        <p style="margin: 4px 0;"><b>Moved in:</b> ${escapeHtml(app.move_in_date || '')}</p>
        <p style="margin: 4px 0;"><b>Proof:</b> ${escapeHtml(String(app.proof_type || '').replace('_', ' '))}</p>
        ${hamperButton(`${SITE_ORIGIN}/hamper/admin.html`, 'Open Hamper admin')}`;
      await trySend(ADMIN_EMAIL, `New Welcome Hamper application: ${String(app.first_name || '')} ${String(app.last_name || '')} (${String(app.community || '')})`,
        hamperEmail('Staff alert', 'New Welcome Hamper application', alert, ADMIN_EMAIL));
      return json({ success: true, first_name: app.first_name || '' });
    }

    // ---- Business accounts (sponsors, /business/), added 2026-11-17 ---------------------
    // Staff create (or reuse) a login for the owner's email, link it to a directory business and
    // email a one-time "set your password" link. Staff never see or set passwords. The link step
    // (wg_admin_set_business_account) refuses staff emails: sponsors must never become staff.
    if (payload.formType === 'staff_account_invite' && payload.record) {
      if (!caller.superAdmin) return json({ error: 'Only Super Admins can create staff or admin accounts.' }, 403);
      const email = String(payload.record.email || '').trim().toLowerCase();
      const fullName = String(payload.record.full_name || '').trim().slice(0, 120);
      const staffRole = String(payload.record.role || '').trim().toLowerCase();
      if (!isValidEmail(email)) return json({ error: 'Enter a valid email address.' }, 400);
      if (!['viewer', 'content_admin', 'second_admin', 'super_admin'].includes(staffRole)) {
        return json({ error: 'Pick a valid staff role (viewer, content_admin, second_admin, super_admin).' }, 400);
      }

      let userId = '';
      try {
        const created = await adminRest('/auth/v1/admin/users', {
          method: 'POST',
          body: JSON.stringify({ email, email_confirm: true, user_metadata: fullName ? { full_name: fullName } : {} }),
        });
        userId = String(created?.id || created?.user?.id || '');
      } catch (e) {
        if (!/already|exists|registered/i.test(String(e))) throw e;
      }

      const isSuperInvite = staffRole === 'super_admin';
      const gen = await adminRest('/auth/v1/admin/generate_link', {
        method: 'POST',
        body: JSON.stringify({
          type: isSuperInvite ? 'recovery' : 'magiclink',
          email,
          options: { redirect_to: `${SITE_ORIGIN}/staff/login.html` },
        }),
      });
      if (!userId) userId = String(gen?.user?.id || gen?.id || '');
      if (!userId) return json({ error: 'Could not resolve user ID for that email.' }, 500);

      const nowIso = new Date().toISOString();
      const expiresIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      const profilePayload: Record<string, unknown> = {
        id: userId,
        email,
        role: staffRole,
        active: true,
        invite_sent_at: nowIso,
        invite_expires_at: expiresIso,
        invite_accepted_at: null,
        ...(fullName ? { full_name: fullName } : {}),
      };
      try {
        await adminRest('/rest/v1/user_profiles?on_conflict=id', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(profilePayload),
        });
      } catch (e) {
        if (/invite_sent_at|invite_expires_at|invite_accepted_at|column/i.test(String(e))) {
          await adminRest('/rest/v1/user_profiles?on_conflict=id', {
            method: 'POST',
            headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify({
              id: userId,
              email,
              role: staffRole,
              active: true,
              ...(fullName ? { full_name: fullName } : {}),
            }),
          });
        } else {
          throw e;
        }
      }

      const setLink = gen && typeof gen.action_link === 'string' && gen.action_link.startsWith('https://') ? gen.action_link : '';
      if (!setLink) return json({ error: 'Account saved, but the sign-in link could not be generated.' }, 500);

      const roleLabelMap: Record<string, string> = {
        viewer: 'Viewer (Read-Only)',
        content_admin: 'Content Admin',
        second_admin: '2nd Admin',
        super_admin: 'Super Admin',
      };
      const roleLabel = roleLabelMap[staffRole] || staffRole;
      const body = isSuperInvite
        ? `
        <p style="text-align: center; margin: 0 0 12px 0;">You have been granted <strong>${escapeHtml(roleLabel)}</strong> access on ${SITE_NAME}.</p>
        <p style="text-align: center; margin: 0 0 12px 0;">Choose your password using the button below, then sign in at <a href="${SITE_ORIGIN}/staff/login.html">${SITE_ORIGIN}/staff/login.html</a>.</p>
        ${hamperButton(setLink, 'Set password & sign in')}
        <p style="text-align: center; margin: 0; font-size: 12px; color: #64748b;">This invitation expires in 14 days and the link works once. Contact ${ADMIN_EMAIL} if you need a new link.</p>`
        : `
        <p style="text-align: center; margin: 0 0 12px 0;">You have been granted <strong>${escapeHtml(roleLabel)}</strong> access on ${SITE_NAME}.</p>
        <p style="text-align: center; margin: 0 0 12px 0;">Click below to sign in with your one-time Magic Link (no password required). For future sign-ins, use the <strong>Email Magic Link</strong> option at <a href="${SITE_ORIGIN}/staff/login.html">${SITE_ORIGIN}/staff/login.html</a>.</p>
        ${hamperButton(setLink, 'Sign in with Magic Link')}
        <p style="text-align: center; margin: 0; font-size: 12px; color: #64748b;">This invitation expires in 14 days and the link works once. Contact ${ADMIN_EMAIL} if you need help.</p>`;
      await sendEmail(email, `${SITE_NAME}: Your ${roleLabel} account is ready`,
        hamperEmail('Staff account', 'Your admin portal access is ready', body, email));
      return json({ success: true, email, role: staffRole, user_id: userId, invite_sent_at: nowIso, invite_expires_at: expiresIso });
    }

    if (payload.formType === 'staff_account_delete' && payload.record) {
      if (!caller.superAdmin) return json({ error: 'Only Super Admins can delete staff invites or accounts.' }, 403);
      const userId = String(payload.record.user_id || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: 'Valid staff user ID is required.' }, 400);
      if (userId === caller.userId) return json({ error: 'You cannot delete your own Super Admin account.' }, 400);

      const protectedOwners = new Set(
        [
          ...(Deno.env.get('PROTECTED_OWNER_EMAILS') || '').split(','),
          ADMIN_EMAIL,
        ]
          .map((e) => String(e || '').trim().toLowerCase())
          .filter(Boolean),
      );

      let targetEmail = '';
      let wasAccepted = false;
      try {
        const rows = await adminRest(`/rest/v1/user_profiles?select=id,email,role,invite_accepted_at&id=eq.${encodeURIComponent(userId)}&limit=1`);
        const prof = Array.isArray(rows) && rows.length ? rows[0] : null;
        if (!prof) return json({ error: 'Staff account or invite not found.' }, 404);
        targetEmail = String(prof.email || '').trim().toLowerCase();
        wasAccepted = Boolean(prof.invite_accepted_at);
      } catch (e) {
        if (/invite_accepted_at|column/i.test(String(e))) {
          const rows = await adminRest(`/rest/v1/user_profiles?select=id,email,role&id=eq.${encodeURIComponent(userId)}&limit=1`);
          const prof = Array.isArray(rows) && rows.length ? rows[0] : null;
          if (!prof) return json({ error: 'Staff account or invite not found.' }, 404);
          targetEmail = String(prof.email || '').trim().toLowerCase();
        } else {
          throw e;
        }
      }

      if (targetEmail && protectedOwners.has(targetEmail)) {
        return json({ error: 'Protected owner Super Admin accounts cannot be deleted.' }, 400);
      }

      await adminRest(`/rest/v1/user_profiles?id=eq.${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { 'Prefer': 'return=minimal' },
      });

      // Remove unaccepted Auth user if not linked to a business account so the email stays clean
      if (!wasAccepted) {
        try {
          const bizRows = await adminRest(`/rest/v1/business_accounts?select=id&user_id=eq.${encodeURIComponent(userId)}&limit=1`);
          if (!Array.isArray(bizRows) || bizRows.length === 0) {
            await adminRest(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
          }
        } catch (authDelErr) {
          console.warn('Auth user cleanup skipped after profile delete:', authDelErr);
        }
      }

      return json({ success: true, deleted_user_id: userId, email: targetEmail });
    }

    if (payload.formType === 'business_account_invite' && payload.record) {
      if (!caller.admin && !caller.service) return json({ error: 'Only signed-in admins can create business accounts.' }, 403);
      const email = String(payload.record.email || '').trim().toLowerCase();
      const businessId = String(payload.record.business_id || '').trim();
      if (!isValidEmail(email)) return json({ error: 'Enter a valid email address.' }, 400);
      if (!/^[0-9a-f-]{36}$/i.test(businessId)) return json({ error: 'Pick the business.' }, 400);
      const biz = await adminRest(`/rest/v1/directory_listings?select=id,name&id=eq.${encodeURIComponent(businessId)}&limit=1`);
      if (!Array.isArray(biz) || !biz.length) return json({ error: 'That business is not in the directory.' }, 400);

      try {
        await adminRest('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, email_confirm: true }) });
      } catch (e) {
        if (!/already|exists|registered/i.test(String(e))) throw e; // existing login: reuse it
      }
      const link = await adminRest('/rest/v1/rpc/wg_admin_set_business_account', {
        method: 'POST',
        body: JSON.stringify({ email_input: email, business_id_input: businessId }),
      });
      if (!link || !link.success) return json({ error: (link && link.error) || 'Could not link the account.' }, 400);

      const gen = await adminRest('/auth/v1/admin/generate_link', {
        method: 'POST',
        body: JSON.stringify({ type: 'recovery', email, options: { redirect_to: `${SITE_ORIGIN}/business/` } }),
      });
      const setLink = gen && typeof gen.action_link === 'string' && gen.action_link.startsWith('https://') ? gen.action_link : '';
      if (!setLink) return json({ error: 'The account is linked, but the set-password link could not be made. Try "Send invite" again.' }, 500);

      const bizName = String(biz[0].name || 'your business');
      const body = `
        <p style="text-align: center; margin: 0 0 12px 0;">${SITE_NAME} has set up a business account for <strong>${escapeHtml(bizName)}</strong>.</p>
        <p style="text-align: center; margin: 0 0 12px 0;">Choose your password with the button below. Then sign in any time at
          <a href="${SITE_ORIGIN}/business/">${SITE_DOMAIN}/business</a> to see how many people click your sponsored spots and listings.</p>
        ${hamperButton(setLink, 'Choose my password')}
        <p style="text-align: center; margin: 0; font-size: 12px; color: #64748b;">This link works once. If it has expired, ask ${SITE_NAME} to send a new one: ${ADMIN_EMAIL}</p>`;
      await sendEmail(email, `${SITE_NAME}: your business account for ${bizName}`,
        hamperEmail('Business account', 'Your business account is ready', body, email));
      return json({ success: true, business: bizName });
    }

    // Admin-only status emails sent from /hamper/admin.html.
    if (payload.formType === 'hamper_notice' && payload.record) {
      if (!caller.admin && !caller.service) return json({ error: 'Not authorized' }, 403);
      const id = String(payload.record.id || '').trim();
      const kind = String(payload.record.kind || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || !['approved', 'declined', 'coupons'].includes(kind)) return json({ error: 'Invalid request' }, 400);
      const app = await loadHamperApplication(`id=eq.${encodeURIComponent(id)}`);
      if (!app) return json({ error: 'Application not found' }, 404);
      const email = String(app.email || '').trim().toLowerCase();
      const first = escapeHtml(app.first_name || '');
      let subj = '';
      let html = '';
      if (kind === 'approved') {
        if (app.status !== 'approved') return json({ error: 'Application is not approved' }, 409);
        subj = `${SITE_NAME}: your Welcome Hamper application is approved`;
        html = hamperEmail('Approved', `You're on the list, ${String(app.first_name || '')}!`, `
          <p style="text-align: center; margin: 0 0 12px 0;">Good news, ${first}: we checked your proof of residence and your household is approved for the Welcome Hamper.</p>
          <p style="text-align: center; margin: 0 0 12px 0;">The program opens in <strong>Spring 2027</strong>. We will email you as soon as your digital coupons from local ${SITE_MUNICIPALITY} businesses are ready.</p>
          ${hamperButton(`${SITE_ORIGIN}/hamper/wallet.html`, 'View my Welcome Hamper')}`, email);
      } else if (kind === 'declined') {
        if (app.status !== 'declined') return json({ error: 'Application is not declined' }, 409);
        const reason = String(app.decline_reason || '').trim();
        subj = `${SITE_NAME}: about your Welcome Hamper application`;
        html = hamperEmail('Application update', 'About your application', `
          <p style="text-align: center; margin: 0 0 12px 0;">Hello ${first}, thank you for applying for the Welcome Hamper. Unfortunately we could not approve your application.</p>
          ${reason ? `<p style="text-align: center; margin: 0 0 12px 0;"><b>Reason:</b> ${escapeHtml(reason)}</p>` : ''}
          <p style="text-align: center; margin: 0;">If you think this is a mistake, email <a href="mailto:${ADMIN_EMAIL}">${ADMIN_EMAIL}</a>.</p>`, email);
      } else {
        const coupons = await adminRest(`/rest/v1/hamper_coupons?select=id&application_id=eq.${encodeURIComponent(id)}&status=eq.available&limit=1`);
        if (!Array.isArray(coupons) || !coupons.length) return json({ error: 'No coupons have been issued yet' }, 409);
        subj = `${SITE_NAME}: your Welcome Hamper coupons are ready`;
        html = hamperEmail('Coupons ready', `Your Welcome Hamper is here, ${String(app.first_name || '')}!`, `
          <p style="text-align: center; margin: 0 0 12px 0;">Your digital coupons from local ${SITE_MUNICIPALITY} businesses are ready. Each coupon has its own code and QR code and can be used once.</p>
          <p style="text-align: center; margin: 0 0 12px 0;">Sign in with this email address (<strong>${escapeHtml(email)}</strong>) to see them, then show the code or QR code at the business.</p>
          ${hamperButton(`${SITE_ORIGIN}/hamper/wallet.html`, 'Open my coupons')}`, email);
      }
      const result = await sendEmail(email, subj, html);
      return json({ success: true, result });
    }

    // These types send caller-chosen content or staff notifications: staff, the pipeline
    // (service key) or the verification steps above only. Closes the open-relay hole.
    // 'partner' and 'claim' build a sign-in style email to any address; the public forms that used
    // them are retired, so only staff may send them (stops branded phishing via this function).
    if (String(payload.formType) === 'newsletter_dispatch' && !caller.admin && !caller.service) {
      return json({ error: 'Admin access required for newsletter dispatch.' }, 403);
    }
    const STAFF_ONLY_TYPES = ['newsletter_dispatch', 'submission_received', 'submission_approved', 'partner', 'claim', 'wallet_activated'];
    if (STAFF_ONLY_TYPES.includes(String(payload.formType)) && !caller.staff && !verifiedListing) {
      return json({ error: 'Not authorized' }, 403);
    }

    // Structured, sanitized email generation (preferred)
    if (payload.formType === 'partner' && payload.record) {
      const r = payload.record;
      if (!isValidEmail(r.contact_email)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = r.contact_email.trim();
      subject = `${SITE_NAME}: Your one-time secure link to sign in`;

      const businessName = escapeHtml(r.business_name);
      const contactName = escapeHtml(r.contact_name);
      const contactEmail = escapeHtml(r.contact_email);
      const contactPhone = escapeHtml(r.contact_phone);
      const offer = escapeHtml(r.offer_details || 'N/A');
      const offerB2C = escapeHtml(r.offer_b2c || r.offer_details || 'N/A');
      const offerB2B = escapeHtml(r.offer_b2b || 'N/A');
      const description = escapeHtml(r.business_description || 'N/A');
      const tier = escapeHtml(r.tier || 'Community Supporter');
      const targetAudience = escapeHtml(r.target_audience || 'Both (B2C & B2B)');
      const newsletter = r.join_newsletter ? 'Yes' : 'No';

      // Only links on our own site, HTML-escaped
      const confirmUrl = escapeHtml(safeSiteUrl(r.confirm_url, `${SITE_ORIGIN}/claim/confirmed?type=New+Business&email=${encodeURIComponent(r.contact_email.trim().toLowerCase())}`));
      const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(r.contact_email.trim().toLowerCase())}`;

      bodyUser = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>

          <div style="text-align: center; margin-bottom: 20px;">
            <span style="display: inline-block; background-color: #dbeafe; color: #1e40af; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 6px 14px; border-radius: 9999px; border: 1px solid #bfdbfe;">
              &#10003; Business Registration Received
            </span>
          </div>

          <h1 style="color: #00008b; text-align: center; font-size: 24px; font-weight: 900; margin: 0 0 16px 0;">
            ${SITE_NAME}!
          </h1>

          <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 24px; text-align: center;">
            Hi <b>${contactName}</b>, this is your one-time secure link to sign in and review your business account.
          </p>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${confirmUrl}" style="background-color: #00008b; color: #ffffff; padding: 14px 32px; text-decoration: none; border-radius: 10px; font-weight: 800; font-size: 16px; display: inline-block;">
              Click here to Sign In
            </a>
          </div>

          <p style="color: #475569; font-size: 14px; line-height: 1.6; text-align: center; margin: 24px 0 0 0;">
            or copy paste this url:<br>
            <a href="${confirmUrl}" style="color: #0284c7; word-break: break-all; font-size: 13px;">${confirmUrl}</a>
          </p>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 28px 0 20px 0;">
            <h3 style="color: #0f172a; margin: 0 0 12px 0; font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Registered Business Summary:</h3>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Business:</b> ${businessName}</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Contact:</b> ${contactName} (${contactPhone})</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Email:</b> ${contactEmail}</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Tier:</b> ${tier}</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Resident Offer (B2C):</b> ${offerB2C}</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Business Offer (B2B):</b> ${offerB2B}</p>
          </div>

          <p style="color: #64748b; font-size: 13px; line-height: 1.6; text-align: center; margin: 0 0 24px 0;">
            Our team is currently reviewing your registration. Once authorized by an administrator, your business will be enabled to redeem customer 6-character voucher codes via the Hamper Merchant Terminal.
          </p>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 20px 0;" />

          <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
            <p style="margin: 0 0 8px 0;">
              You're receiving this email because you registered a local business with ${SITE_NAME}.
            </p>
            <p style="margin: 0;">
              ${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada<br>
              <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">
                Unsubscribe
              </a>
            </p>
          </div>
        </div>
      `;

      bodyAdmin = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border-left: 4px solid #00008b; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
          <div style="background-color: #ffffff; padding: 0 0 16px 0; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; text-align: center;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>
          <h2 style="color: #111827; margin-top: 0;">New Partner Registration</h2>
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Business:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${businessName}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Contact:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${contactName}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Email:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${contactEmail}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Phone:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${contactPhone}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Offer:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${offer}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Description:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${description}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Tier:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${tier}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Target Audience:</td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb; font-weight: bold; color: #111827;">${targetAudience}</td></tr>
            <tr><td style="padding: 8px 0; color: #6b7280;">Newsletter Opt-in:</td><td style="padding: 8px 0; font-weight: bold; color: #111827;">${newsletter}</td></tr>
          </table>
          <div style="margin-top: 20px;">
            <a href="${SITE_ORIGIN}/admin" style="background-color: #00008b; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Approve in Admin Portal</a>
          </div>
        </div>
      `;
    } else if (payload.formType === 'claim' && payload.record) {
      const r = payload.record;
      if (!isValidEmail(r.email)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = r.email.trim();
      subject = `${SITE_NAME}: Your one-time secure link to sign in`;

      // Only links on our own site, HTML-escaped
      const confirmUrl = escapeHtml(safeSiteUrl(r.confirm_url, `${SITE_ORIGIN}/wallet?token=${encodeURIComponent(r.confirmation_token || '')}&email=${encodeURIComponent(r.email || '')}`));
      const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(r.email || '')}`;

      bodyUser = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>

          <h1 style="color: #00008b; text-align: center; font-size: 22px; font-weight: 900; margin: 0 0 16px 0;">
            ${SITE_NAME}!
          </h1>

          <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 24px; text-align: center;">
            This is your one-time secure link to sign in.
          </p>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${confirmUrl}" style="background-color: #00008b; color: #ffffff; padding: 14px 32px; text-decoration: none; border-radius: 10px; font-weight: 800; font-size: 16px; display: inline-block;">
              Click here
            </a>
          </div>

          <p style="color: #475569; font-size: 14px; line-height: 1.6; text-align: center; margin: 24px 0 0 0;">
            or copy paste this url:<br>
            <a href="${confirmUrl}" style="color: #0284c7; word-break: break-all; font-size: 13px;">${confirmUrl}</a>
          </p>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 32px 0 20px 0;" />

          <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
            <p style="margin: 0 0 8px 0;">
              You're receiving this email because you signed up for a ${SITE_NAME} Hamper.
            </p>
            <p style="margin: 0;">
              ${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada<br>
              <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">
                Unsubscribe
              </a>
            </p>
          </div>
        </div>
      `;

      bodyAdmin = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border-left: 4px solid #00008b; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
          <div style="background-color: #ffffff; padding: 0 0 16px 0; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; text-align: center;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>
          <h2 style="color: #111827; margin-top: 0;">New Package Claim</h2>
          <p><strong>Name:</strong> ${escapeHtml(r.full_name)}</p>
          <p><strong>Email:</strong> ${escapeHtml(r.email)}</p>
          <p><strong>Type:</strong> ${escapeHtml(r.user_type || 'Newcomer')}</p>
          <p><strong>Address:</strong> ${escapeHtml(r.address || '')}</p>
          <div style="margin-top: 20px;">
            <a href="${SITE_ORIGIN}/admin" style="background-color: #00008b; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">View in Admin Portal</a>
          </div>
        </div>
      `;
    } else if (payload.formType === 'wallet_activated' && payload.record) {
      const r = payload.record;
      if (!isValidEmail(r.email)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = r.email.trim();
      subject = `${SITE_NAME}! Your Digital Wallet is Activated & Offers are Ready to Redeem`;

      const recipientName = escapeHtml(r.first_name || r.full_name?.split(' ')[0] || (r.user_type === 'New Business' ? 'Business Partner' : 'Neighbour'));
      const walletUrl = escapeHtml(safeSiteUrl(r.wallet_url, `${SITE_ORIGIN}/wallet?email=${encodeURIComponent(r.email.trim().toLowerCase())}`));
      const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(r.email.trim().toLowerCase())}`;

      bodyUser = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>

          <div style="text-align: center; margin-bottom: 20px;">
            <span style="display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 6px 14px; border-radius: 9999px; border: 1px solid #a7f3d0;">
              &#10003; Verification Approved &bull; Wallet Activated
            </span>
          </div>

          <h1 style="color: #00008b; text-align: center; font-size: 24px; font-weight: 900; margin: 0 0 16px 0;">
            ${SITE_NAME}!
          </h1>

          <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 16px; text-align: center;">
            Hello ${recipientName},
          </p>

          <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 24px; text-align: center;">
            Great news! Your ${SITE_NAME} verification has been approved. Your <strong>Digital Perk Pass Wallet</strong> is officially activated and your exclusive local merchant offers are ready to redeem!
          </p>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${walletUrl}" style="background-color: #00008b; color: #ffffff; padding: 14px 34px; text-decoration: none; border-radius: 12px; font-weight: 800; font-size: 16px; display: inline-block; box-shadow: 0 4px 8px rgba(0,0,139,0.25);">
              Access My Digital Wallet &rarr;
            </a>
          </div>

          <p style="color: #475569; font-size: 13px; line-height: 1.6; text-align: center; margin: 20px 0;">
            or copy and paste this URL into your browser:<br>
            <a href="${walletUrl}" style="color: #0284c7; word-break: break-all; font-size: 13px;">${walletUrl}</a>
          </p>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin: 28px 0; text-align: left;">
            <h3 style="color: #0f172a; font-size: 14px; font-weight: 800; margin: 0 0 8px 0; text-transform: uppercase; letter-spacing: 0.5px;">
              How to Redeem In-Store:
            </h3>
            <ol style="margin: 0; padding-left: 20px; color: #475569; font-size: 13px; line-height: 1.6;">
              <li style="margin-bottom: 4px;">Visit any participating ${SITE_NAME} partner business.</li>
              <li style="margin-bottom: 4px;">Open your Digital Wallet and tap <strong>&ldquo;Present Offer&rdquo;</strong> on the voucher you wish to use.</li>
              <li>Present the 6-character code (e.g. <code>WG2345</code>, no hyphen) to the cashier to claim your perk.</li>
            </ol>
          </div>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 32px 0 20px 0;" />

          <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
            <p style="margin: 0 0 8px 0;">
              You're receiving this email because you signed up for a ${SITE_NAME} Hamper.
            </p>
            <p style="margin: 0;">
              ${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada<br>
              <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">
                Unsubscribe
              </a>
            </p>
          </div>
        </div>
      `;

      bodyAdmin = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border-left: 4px solid #10b981; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
          <div style="background-color: #ffffff; padding: 0 0 16px 0; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; text-align: center;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>
          <h2 style="color: #111827; margin-top: 0;">Wallet Activated &amp; Notification Dispatched</h2>
          <p><strong>Recipient:</strong> ${escapeHtml(r.full_name || recipientName)}</p>
          <p><strong>Email:</strong> ${escapeHtml(r.email)}</p>
          <p><strong>Type:</strong> ${escapeHtml(r.user_type || 'Resident')}</p>
          <p><strong>Vouchers Issued:</strong> ${escapeHtml(String(r.coupons_issued || 0))}</p>
        </div>
      `;
    } else if (payload.formType === 'newsletter_signup' && payload.record) {
      const r = payload.record;
      if (!isValidEmail(r.email)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = r.email.trim();
      const email = escapeHtml(r.email);
      // 2026-11-13: the confirmation token is looked up here, never taken from the browser.
      // 2026-11-17: so are the name, area and edition: text from the request never goes into the email.
      let token = '';
      let stored: any = {};
      try {
        const subRows = await adminRest(`/rest/v1/newsletter_subscribers?select=unsubscribe_token,first_name,community_area,audience_type&email=eq.${encodeURIComponent(toUser.toLowerCase())}&status=eq.pending&limit=1`);
        if (Array.isArray(subRows) && subRows.length) stored = subRows[0] || {};
        if (stored.unsubscribe_token) token = String(stored.unsubscribe_token);
      } catch (e) {
        console.warn('Subscriber token lookup failed:', e);
      }
      // Return uniform 200 to prevent subscriber enumeration & never re-email active/unsubscribed addresses
      if (!token) return respond({ success: true });
      const firstName = escapeHtml(String(stored.first_name || '').slice(0, 80) || 'Neighbour');
      const area = escapeHtml(String(stored.community_area || '').slice(0, 80) || `All ${SITE_NAME.replace(/^Welcome\s+/i, '')}`);
      const audience = String(stored.audience_type || 'reader');
      const expMs = Date.now() + CONFIRM_TTL_MS;
      const sig = await hmacConfirmSig(token, expMs);
      const confirmUrl = `${SITE_ORIGIN}/news/confirm.html?token=${encodeURIComponent(token)}&exp=${expMs}&sig=${encodeURIComponent(sig)}`;

      subject = `Confirm your subscription to the ${SITE_NAME} Newsletter`;

      bodyUser = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 24px auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px 28px; text-align: center; box-shadow: 0 4px 12px rgba(15,23,42,0.06);">
          <div style="text-align: center; margin-bottom: 18px;">
            <img src="${SITE_LOGO_URL}" alt="${escapeHtml(SITE_NAME)}" style="max-width: 240px; height: auto;" />
          </div>
          <div style="display: inline-block; background-color: #dbeafe; color: #1e40af; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 4px 10px; border-radius: 4px; margin-bottom: 12px;">
            Confirm Your Email Address
          </div>
          <h2 style="margin: 0 0 12px 0; color: #00008b; font-size: 24px;">Welcome to ${escapeHtml(SITE_NAME)}, ${firstName}!</h2>
          <p style="margin: 0 0 22px 0; color: #334155; font-size: 15px; line-height: 1.6;">
            Please click the button below to confirm your email address (<b>${email}</b>) and activate your subscription.
            Once you confirm, you will receive the <b>next edition of the ${escapeHtml(SITE_NAME)} Newsletter</b>.
          </p>
          <a href="${confirmUrl}" style="background-color: #00008b; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 15px; display: inline-block;">
            &#10003; Confirm My Email Address
          </a>
          <p style="margin: 14px 0 0 0; font-size: 12px; font-weight: 600; color: #475569;">
            This confirmation link expires in 24 hours.
          </p>
          <p style="margin: 14px 0 0 0; font-size: 12px; color: #64748b; line-height: 1.5;">
            Or copy and paste this link into your browser:<br>
            <a href="${confirmUrl}" style="color: #0284c7; word-break: break-all;">${confirmUrl}</a>
          </p>
        </div>
      `;

      // 2026-11-17: no staff notification on newsletter signup per Robert's request (saves inbox noise & credits).
    } else if ((payload.formType === 'newsletter_confirmed' || payload.formType === 'newsletter_resend') && payload.record) {
      const r = payload.record;
      if (!isValidEmail(r.email)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = r.email.trim();
      const firstName = escapeHtml(r.first_name || 'Neighbour');
      const audience = String(r.audience_type || 'reader');
      const token = String(r.token || r.unsubscribe_token || '');

      const editionToFetch = audience === 'vendor' ? 'vendor' : 'reader';
      const latest = await fetchLatestNewsletterHtml(editionToFetch, token);

      subject = latest.subject;

      const confirmedHeaderHtml = payload.formType === 'newsletter_confirmed' ? `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 16px auto 8px auto; background-color: #f0fdf4; border: 1px solid #86efac; border-radius: 8px; padding: 14px 18px; text-align: center; color: #166534; font-size: 14px;">
          <b>&#10003; Subscription Confirmed!</b> Thank you, ${firstName} — here is the latest edition of the ${SITE_NAME} Newsletter.
        </div>
      ` : '';

      bodyUser = latest.html
        ? `${confirmedHeaderHtml}\n${latest.html}`
        : `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 24px auto; padding: 28px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; text-align: center;">
            <div style="margin-bottom: 20px;">
              <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 220px; height: auto;" />
            </div>
            <h2 style="color: #00008b; margin-top: 0;">&#10003; Your Subscription is Confirmed!</h2>
            <p style="color: #334155; font-size: 15px; line-height: 1.6;">
              Thank you for confirming your email address, ${firstName}. You are now subscribed to both the Monday (Monday–Friday listings) and Thursday (this coming weekend & next weekend, Friday–Sunday listings) ${SITE_NAME} Newsletter editions!
            </p>
          </div>
        `;
    } else if (payload.formType === 'newsletter_dispatch' && payload.record) {
      const r = payload.record;
      if (!isValidEmail(r.email)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = r.email.trim();
      subject = String(r.subject || `${SITE_NAME} • Weekly Community Newsletter`);
      bodyUser = String(r.html_body || '');
      if (!bodyUser) {
        return new Response(JSON.stringify({ error: "Missing html_body" }), { status: 400 });
      }
    } else if (payload.formType === 'submission_received' && payload.record) {
      const r = payload.record;
      const targetEmail = r.contact_email || r.submitter_email;
      if (!isValidEmail(targetEmail)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = targetEmail.trim();
      const contactName = escapeHtml(r.contact_name || 'Community Partner');
      const itemTitle = escapeHtml(r.title || 'Community Listing');
      const itemType = escapeHtml(r.type || 'Submission');
      const itemOrg = escapeHtml(r.business_name || '');
      const itemDate = escapeHtml(r.event_date_label || 'Upcoming');
      const itemLoc = escapeHtml(r.location || `${SITE_MUNICIPALITY}, ON`);
      const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(toUser)}`;

      subject = `Thank you for your submission to ${SITE_NAME}! [${itemType} Received]`;

      bodyUser = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>

          <div style="text-align: center; margin-bottom: 20px;">
            <span style="display: inline-block; background-color: #dbeafe; color: #1e40af; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 6px 14px; border-radius: 9999px; border: 1px solid #bfdbfe;">
              &#10003; ${itemType} Received &bull; Verification Queue
            </span>
          </div>

          <h1 style="color: #00008b; text-align: center; font-size: 24px; font-weight: 900; margin: 0 0 16px 0;">
            Thank You, ${contactName}!
          </h1>

          <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 24px; text-align: center;">
            We have securely received your <strong>${itemType}</strong> submission for <strong>${itemTitle}</strong>. 
            Our community editorial team reviews all submissions to verify accuracy for local residents (typically within 1–2 business days).
          </p>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0; text-align: left;">
            <h3 style="color: #0f172a; margin: 0 0 12px 0; font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">
              Submission Summary:
            </h3>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Title:</b> ${itemTitle}</p>
            ${itemOrg ? `<p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Organization / Business:</b> ${itemOrg}</p>` : ''}
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Date &amp; Schedule:</b> ${itemDate}</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Location:</b> ${itemLoc}</p>
            <p style="margin: 6px 0; font-size: 14px; color: #334155;"><b>Status:</b> Queued for Verification</p>
          </div>

          <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 18px; margin: 24px 0; text-align: left;">
            <h4 style="color: #1e40af; margin: 0 0 6px 0; font-size: 14px; font-weight: 800;">
              What Happens Next:
            </h4>
            <p style="margin: 0; font-size: 13px; color: #1e3a8a; line-height: 1.5;">
              As soon as an administrator verifies and approves your listing, you will receive an approval email with your direct share link. 
              Your approved listing will also be scheduled for inclusion in our upcoming weekly ${SITE_NAME} newsletter!
            </p>
          </div>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 28px 0 20px 0;" />

          <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
            <p style="margin: 0 0 8px 0;">
              You received this message because you submitted a community listing on ${SITE_NAME}.
            </p>
            <p style="margin: 0;">
              ${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada<br>
              <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">Unsubscribe</a>
            </p>
          </div>
        </div>
      `;

      adminSubject = `[Staff Alert] New ${itemType} awaiting review: ${itemTitle}`;
      bodyAdmin = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border-left: 4px solid #00008b; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
          <div style="background-color: #ffffff; padding: 0 0 16px 0; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; text-align: center;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>
          <h2 style="color: #111827; margin-top: 0;">New ${itemType} Awaiting Review (email verified)</h2>
          <p><strong>Title:</strong> ${itemTitle}</p>
          <p><strong>Organization:</strong> ${itemOrg || 'N/A'}</p>
          <p><strong>Contact:</strong> ${contactName} (${escapeHtml(toUser)})</p>
          <p><strong>Date:</strong> ${itemDate}</p>
          <p><strong>Location:</strong> ${itemLoc}</p>
          <div style="margin-top: 20px;">
            <a href="${SITE_ORIGIN}/staff/admin-approvals.html" style="background-color: #00008b; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Open the Approvals Queue</a>
          </div>
        </div>
      `;
    } else if (payload.formType === 'submission_approved' && payload.record) {
      const r = payload.record;
      const targetEmail = r.contact_email || r.submitter_email;
      if (!isValidEmail(targetEmail)) {
        return new Response(JSON.stringify({ error: "Invalid email address" }), { status: 400 });
      }
      toUser = targetEmail.trim();
      const contactName = escapeHtml(r.contact_name || 'Community Partner');
      const itemTitle = escapeHtml(r.title || 'Community Listing');
      const itemType = escapeHtml(r.type || 'Listing');
      const liveUrl = safeSiteUrl(r.live_url, `${SITE_ORIGIN}/events/${encodeURIComponent(r.slug || '')}`);
      const unsubscribeUrl = `${SITE_ORIGIN}/news/unsubscribe.html?email=${encodeURIComponent(toUser)}`;
      const hasImage = Boolean(r.image_url && !String(r.image_url).startsWith('pending:'));

      const encodedUrl = encodeURIComponent(liveUrl);
      const liveUrlHtml = escapeHtml(liveUrl);
      const shareTitle = encodeURIComponent(`Check out ${r.title} on ${SITE_NAME}!`);
      const fbShare = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
      const xShare = `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${shareTitle}`;
      const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
      const waShare = `https://api.whatsapp.com/send?text=${shareTitle}%20${encodedUrl}`;

      subject = `🎉 Your listing is live on ${SITE_NAME}! Here is your share link`;

      bodyUser = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 30px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${SITE_LOGO_URL}" alt="${SITE_NAME}" style="max-width: 240px; height: auto;" />
          </div>

          <div style="text-align: center; margin-bottom: 20px;">
            <span style="display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; padding: 6px 14px; border-radius: 9999px; border: 1px solid #a7f3d0;">
              &#10003; Verification Approved &bull; Published Live
            </span>
          </div>

          <h1 style="color: #00008b; text-align: center; font-size: 24px; font-weight: 900; margin: 0 0 16px 0;">
            Congratulations, ${contactName}!
          </h1>

          <p style="color: #334155; font-size: 16px; line-height: 1.6; margin-bottom: 24px; text-align: center;">
            Great news! Your <strong>${itemType}</strong> for <strong>${itemTitle}</strong> has been officially verified and published to the live ${SITE_NAME} directory and newsletter calendar!
          </p>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${liveUrlHtml}" style="background-color: #00008b; color: #ffffff; padding: 14px 34px; text-decoration: none; border-radius: 12px; font-weight: 800; font-size: 16px; display: inline-block; box-shadow: 0 4px 8px rgba(0,0,139,0.25);">
              View My Published Listing &rarr;
            </a>
          </div>

          <p style="color: #475569; font-size: 13px; line-height: 1.6; text-align: center; margin: 16px 0;">
            Direct URL:<br>
            <a href="${liveUrlHtml}" style="color: #0284c7; word-break: break-all; font-size: 13px;">${liveUrlHtml}</a>
          </p>

          <!-- Social Media Share Box -->
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 22px; margin: 28px 0; text-align: center;">
            <h3 style="color: #0f172a; margin: 0 0 6px 0; font-size: 15px; font-weight: 800;">
              Share Your Listing on Social Media
            </h3>
            <p style="color: #64748b; font-size: 12px; margin: 0 0 16px 0;">
              ${hasImage 
                ? 'Your approved photo has been set as the social media preview card!' 
                : `Your listing will automatically display the official ${SITE_NAME} community banner when shared!`}
            </p>

            <div style="display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;">
              <a href="${fbShare}" target="_blank" style="background-color: #1877f2; color: #ffffff; font-weight: 700; font-size: 12px; padding: 8px 16px; border-radius: 8px; text-decoration: none; display: inline-block;">Facebook</a>
              <a href="${xShare}" target="_blank" style="background-color: #000000; color: #ffffff; font-weight: 700; font-size: 12px; padding: 8px 16px; border-radius: 8px; text-decoration: none; display: inline-block;">X (Twitter)</a>
              <a href="${liShare}" target="_blank" style="background-color: #0a66c2; color: #ffffff; font-weight: 700; font-size: 12px; padding: 8px 16px; border-radius: 8px; text-decoration: none; display: inline-block;">LinkedIn</a>
              <a href="${waShare}" target="_blank" style="background-color: #25d366; color: #ffffff; font-weight: 700; font-size: 12px; padding: 8px 16px; border-radius: 8px; text-decoration: none; display: inline-block;">WhatsApp</a>
            </div>
          </div>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 28px 0 20px 0;" />

          <div style="text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
            <p style="margin: 0 0 8px 0;">
              ${SITE_NAME} &bull; ${SITE_MUNICIPALITY}, Ontario, Canada
            </p>
            <p style="margin: 0;">
              <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">Unsubscribe</a>
            </p>
          </div>
        </div>
      `;
    } else {
      return new Response(JSON.stringify({ error: "Invalid email payload format" }), {
        headers: { "Content-Type": "application/json" },
        status: 400,
      });
    }

    if (verifiedListing) {
      // The listing is already confirmed (saved above): a failed email must not undo that for the user.
      await trySend(toUser, subject, bodyUser);
      if (bodyAdmin) await trySend(ADMIN_EMAIL, adminSubject || subject, bodyAdmin);
      return json({ success: true, verified: verifiedListing });
    }
    const userResult = await sendEmail(toUser, subject, bodyUser);
    const adminSent = bodyAdmin ? await trySend(ADMIN_EMAIL, adminSubject || subject, bodyAdmin) : null;

    return json({ success: true, userResult, adminSent, verified: verifiedListing });

  } catch (error) {
    // Details stay in the function log; callers get a plain message (no table or provider errors).
    console.error("Email Error:", error);
    return new Response(JSON.stringify({ error: 'The email could not be sent. Please try again later.' }), {
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": reqOrigin, "Vary": "Origin" },
      status: 500,
    });
  }
});