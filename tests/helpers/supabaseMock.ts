import type { Page } from '@playwright/test';

const MOCK_USER = {
  id: '00000000-0000-4000-8000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'qa-admin@welcomeeg.ca',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  user_metadata: { full_name: 'QA Admin', role: 'admin' },
  app_metadata: { provider: 'email', providers: ['email'] },
};

function makeMockJwt(expUnix: number): string {
  const b64 = (obj: object) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const payload = b64({
    sub: MOCK_USER.id,
    email: MOCK_USER.email,
    role: 'authenticated',
    aud: 'authenticated',
    exp: expUnix,
  });
  return `${header}.${payload}.mock-signature`;
}

const EXP_UNIX = Math.floor(Date.now() / 1000) + 86400;

const MOCK_SESSION = {
  access_token: makeMockJwt(EXP_UNIX),
  token_type: 'bearer',
  expires_in: 86400,
  expires_at: EXP_UNIX,
  refresh_token: 'mock-refresh-token-for-qa',
  user: MOCK_USER,
};

const MOCK_EVENTS = [
  {
    id: 'evt-1',
    title: 'East Gwillimbury Farmers Market & Community Craft Fair at Civic Centre',
    event_date: '2026-12-05',
    start_time: '09:00',
    end_time: '14:00',
    location: '19000 Leslie St, Sharon, ON',
    municipality: 'East Gwillimbury',
    community: 'Sharon',
    category: 'Community',
    status: 'pending',
    approved: false,
    confidence_score: 0.92,
    description: 'Weekly local produce, artisans, and live music in Sharon.',
    source_url: 'https://welcomeeg.ca/events/farmers-market-sharon-very-long-slug-example-for-wrapping-check',
    created_at: '2026-11-27T10:00:00Z',
  },
  {
    id: 'evt-2',
    title: 'Holland Landing Winter Skate Night',
    event_date: '2026-12-12',
    start_time: '18:00',
    end_time: '20:30',
    location: 'Holland Landing Community Centre',
    municipality: 'East Gwillimbury',
    community: 'Holland Landing',
    category: 'Family',
    status: 'approved',
    approved: true,
    confidence_score: 0.95,
    description: 'Free family skating with hot chocolate.',
    source_url: 'https://welcomeeg.ca/events',
    created_at: '2026-11-26T10:00:00Z',
  },
];

const MOCK_DINING = [
  {
    id: 'din-1',
    business_name: 'Sharon Creek Bistro & Bakery',
    title: 'Weekend Brunch Special & Wood-Fired Flatbreads',
    location: 'Sharon, East Gwillimbury',
    municipality: 'East Gwillimbury',
    category: 'Restaurant',
    status: 'pending',
    approved: false,
    description: 'Fresh local ingredients every Saturday and Sunday.',
    created_at: '2026-11-27T12:00:00Z',
  },
];

const MOCK_SALES = [
  {
    id: 'sal-1',
    business_name: 'Mount Albert Hardware & Supply',
    title: '20% Off Winter Snow Removal Tools & Salt',
    location: 'Mount Albert, East Gwillimbury',
    municipality: 'East Gwillimbury',
    category: 'Retail',
    status: 'pending',
    approved: false,
    description: 'Valid through December 15 while supplies last.',
    created_at: '2026-11-27T12:00:00Z',
  },
];

const MOCK_BUSINESSES = [
  {
    id: 'biz-1',
    name: 'Queensville Coffee Roasters',
    slug: 'queensville-coffee-roasters',
    category: 'Cafe & Bakery',
    community: 'Queensville',
    municipality: 'East Gwillimbury',
    address: '15900 Leslie St, Queensville, ON',
    phone: '905-555-0142',
    website: 'https://welcomeeg.ca',
    approved: true,
    is_sponsored: true,
  },
];

export async function setupSupabaseMocks(
  page: Page,
  options: { authenticated?: boolean } = {}
): Promise<void> {
  const { authenticated = false } = options;

  if (authenticated) {
    await page.addInitScript(
      ({ session, user }) => {
        try {
          const refs = ['cyxomkhydsmttefanalx', 'dtyyptbqbwvwxvtexenr'];
          for (const ref of refs) {
            localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session));
          }
          localStorage.setItem('gd_auth_user', JSON.stringify({ email: user.email, role: 'admin' }));
          localStorage.setItem('wg_user_email', user.email);
          localStorage.setItem('wg_user_role', 'admin');
        } catch (_) {}
      },
      { session: MOCK_SESSION, user: MOCK_USER }
    );
  }

  await page.route('https://*.supabase.co/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    const accept = req.headers()['accept'] || '';
    const wantsSingle = accept.includes('vnd.pgrst.object');

    if (url.includes('/auth/v1/user')) {
      return route.fulfill({
        status: authenticated ? 200 : 401,
        contentType: 'application/json',
        body: JSON.stringify(authenticated ? MOCK_USER : { error: 'Not authenticated' }),
      });
    }

    if (url.includes('/auth/v1/token')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_SESSION),
      });
    }

    if (url.includes('/rest/v1/user_profiles')) {
      const profile = {
        id: MOCK_USER.id,
        email: MOCK_USER.email,
        role: 'admin',
        active: true,
        full_name: 'QA Admin',
      };
      return route.fulfill({
        status: 200,
        contentType: wantsSingle ? 'application/vnd.pgrst.object+json' : 'application/json',
        body: JSON.stringify(authenticated ? (wantsSingle ? profile : [profile]) : (wantsSingle ? null : [])),
      });
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    }

    if (url.includes('/rest/v1/events')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': `0-${MOCK_EVENTS.length - 1}/${MOCK_EVENTS.length}` },
        body: JSON.stringify(wantsSingle ? MOCK_EVENTS[0] : MOCK_EVENTS),
      });
    }

    if (url.includes('/rest/v1/dining')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': `0-${MOCK_DINING.length - 1}/${MOCK_DINING.length}` },
        body: JSON.stringify(wantsSingle ? MOCK_DINING[0] : MOCK_DINING),
      });
    }

    if (url.includes('/rest/v1/vendor_sales')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': `0-${MOCK_SALES.length - 1}/${MOCK_SALES.length}` },
        body: JSON.stringify(wantsSingle ? MOCK_SALES[0] : MOCK_SALES),
      });
    }

    if (url.includes('/rest/v1/businesses')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': `0-${MOCK_BUSINESSES.length - 1}/${MOCK_BUSINESSES.length}` },
        body: JSON.stringify(wantsSingle ? MOCK_BUSINESSES[0] : MOCK_BUSINESSES),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'content-range': '0-0/0' },
      body: JSON.stringify(wantsSingle ? null : []),
    });
  });
}
