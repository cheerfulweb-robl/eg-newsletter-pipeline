-- 20270120_publish_reporting_press_release.sql
-- Publishes the Free Local Visibility & Sponsor Performance Reporting press release
-- on Welcome East Gwillimbury with full JSON-LD LocalBusiness NAP & OG metadata.

insert into public.press_articles (
  title,
  slug,
  summary,
  content,
  business_name,
  business_address,
  business_phone,
  business_website,
  image_url,
  image_alt,
  image_caption,
  status,
  published_at
) values (
  'Welcome East Gwillimbury Launches Free Local Visibility & Sponsor Performance Reporting for #ShopLocal Businesses',
  'free-local-visibility-and-sponsor-reporting-for-east-gwillimbury-businesses',
  'Claimed East Gwillimbury businesses can now track resident views and clicks at no cost (subject to account verification), while advertising partners gain full impression, click-through, and scheduled email reporting.',
  $$<p><strong>EAST GWILLIMBURY, ON</strong> &mdash; Local business owners across Holland Landing, Mount Albert, Queensville, Sharon, Holt, Brown Hill, Ravenshoe, Zephyr, and surrounding East Gwillimbury communities now have a clearer, simpler way to see how residents discover and connect with them online. Welcome East Gwillimbury has launched an upgraded <strong>Business &amp; Advertiser Reporting Dashboard</strong> designed specifically to support our <strong>#ShopLocal</strong> partners with real, actionable local numbers.</p>
<p>Whether you run a family restaurant, retail shop, service business, or local venue, knowing what brings neighbours through your door matters. Our new reporting tools give both free business listings and paid sponsors transparent insight into their local reach&mdash;without complicated jargon or extra fees.</p>
<h2>Free Reporting for Claimed Businesses <em>(Subject to Account Verification)</em></h2>
<p>Every business listed in the Welcome East Gwillimbury Business Directory can claim their profile at no cost. Once your account is verified, you unlock access to the <strong>Business &amp; Advertiser Portal</strong>, including:</p>
<ul>
<li><strong>Live Traffic &amp; Click Counts:</strong> See how many East Gwillimbury residents view your business page and click your website, phone number, directions, events, dining specials, or sales.</li>
<li><strong>Interactive Dashboard &amp; Archives:</strong> Toggle between <strong>Numbers</strong> (sortable tables) and <strong>Chart</strong> views, filter custom date ranges, browse automatically archived past months, or print a clean PDF summary.</li>
<li><strong>Optional Automated Email Reports:</strong> Choose whether to receive <strong>Weekly (Tuesday&ndash;Monday)</strong> reports delivered every <strong>Wednesday</strong>, <strong>Monthly</strong> summaries delivered on the <strong>3rd of each month</strong> (timed to avoid the first-of-the-month inbox rush), or turn email delivery ON or OFF anytime right from your dashboard.</li>
</ul>
<h2>Full Analytics for #ShopLocal Advertising Partners</h2>
<p>For businesses looking to expand their visibility even further, Welcome East Gwillimbury's paid sponsorship options include full end-to-end performance reporting:</p>
<ul>
<li><strong>Quick Search Sponsored Keywords:</strong> Track how often your keyword pill appears to local searchers (<strong>Impressions</strong>), how many residents click through (<strong>Clicks</strong>), and your <strong>Click-Through Rate (CTR)</strong>.</li>
<li><strong>Sitewide Photo Gallery Slider Spots:</strong> Unlimited-capacity gallery spots link directly to your business profile and track <strong>Impressions</strong>, <strong>Clicks</strong>, and <strong>CTR</strong> automatically.</li>
<li><strong>Newsletter Ad Placements:</strong> Measure direct resident click-throughs from our Monday and Thursday community briefings.</li>
<li><strong>Press Releases:</strong> Sponsored or community press releases include optional <strong>Daily</strong>, <strong>Weekly</strong>, and <strong>Monthly</strong> view and outbound click reports (off by default, enabled on request).</li>
</ul>
<h2>Built for Local Connections</h2>
<p>&ldquo;Our goal has always been to make it easy for East Gwillimbury residents to find and support the businesses right in their own community,&rdquo; said the Welcome East Gwillimbury team. &ldquo;Giving local owners clear visibility into their views, impressions, and clicks&mdash;whether they're using a free claimed profile or running a sponsored campaign&mdash;helps every #ShopLocal partner see the real value of local engagement.&rdquo;</p>
<h2>How to Get Started</h2>
<ul>
<li><strong>Claim Your Business (Free):</strong> Visit <a href="https://welcomeeg.ca/claim-benefits">welcomeeg.ca/claim-benefits</a> to request ownership of your listing <em>(subject to account verification)</em>.</li>
<li><strong>Explore Advertising Options:</strong> Visit <a href="https://welcomeeg.ca/advertise">welcomeeg.ca/advertise</a> to view Quick Search, Photo Gallery, Newsletter, and Press Release packages.</li>
<li><strong>Already Verified?</strong> Sign in anytime at <a href="https://welcomeeg.ca/business/">welcomeeg.ca/business/</a> to view your dashboard and manage your email report preferences.</li>
</ul>$$,
  'Welcome East Gwillimbury',
  'East Gwillimbury, Ontario',
  '(905) 999-1464',
  'https://welcomeeg.ca',
  'https://welcomeeg.ca/welcomeeg-home-page.png',
  'Welcome East Gwillimbury Free Local Visibility and Sponsor Performance Reporting',
  'Welcome East Gwillimbury — Free & Sponsor Reporting for #ShopLocal Businesses',
  'published',
  '2026-11-28T20:54:00-05:00'
)
on conflict (slug) do update set
  title = excluded.title,
  summary = excluded.summary,
  content = excluded.content,
  business_name = excluded.business_name,
  business_address = excluded.business_address,
  business_phone = excluded.business_phone,
  business_website = excluded.business_website,
  image_url = excluded.image_url,
  image_alt = excluded.image_alt,
  image_caption = excluded.image_caption,
  status = excluded.status,
  published_at = excluded.published_at;
