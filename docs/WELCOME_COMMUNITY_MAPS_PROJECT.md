# Welcome Community Maps — implementation specification
**First campaign:** Light Up York Region 2026 | **Version:** 1.1 | **Date:** 2026-11-24

## 1. Agent mandate
You are the senior full-stack engineer implementing a production-ready, reusable community mapping module for WelcomeGeorgina.ca and WelcomeEG. Deliver working code, migrations, tests, documentation and deployment instructions, not just mockups. Inspect the existing repositories and deployment workflows first. The known Georgina repository is https://github.com/cheerfulweb-robl/georgina-newsletter-pipeline/; confirm access and the exact WelcomeEG repository/domain before integrating. Do not assume the existing frontend framework or database schema. Prefer React/TypeScript for the new module if compatible, otherwise integrate with the existing stack. Do not rewrite existing websites. Use a feature branch and reviewable commits. Never deploy, apply production migrations, change secrets or overwrite existing data without explicit approval. Record findings, assumptions and unresolved issues in IMPLEMENTATION_PLAN.md. Stop for approval if a paid service, destructive operation or architectural incompatibility is discovered.

## 2. Product objectives
Create a free, mobile-first regional discovery experience that gives residents a reason to return, share and subscribe. Support individual decorated homes, entire streets, neighbourhood hotspots, curated driving tours and participating businesses. Launch with Georgina and East Gwillimbury; allow later expansion to Newmarket, Bradford and other municipalities without code changes. Bradford is outside York Region, so regional branding must remain configurable. No fabricated listings, votes, photos or sponsors in production. The same system must later support Halloween, garage sales, farm stands and public attractions.

### Success metrics
Track approved listings, active neighbourhoods, unique visitors per domain, return visits, tour starts, directions clicks, shares, newsletter opt-ins, sponsor clicks, moderation time, rejected submissions and infrastructure usage. Initial campaign targets (not forecasts): 50 approved displays, 10 neighbourhoods, 3 curated routes, 100 newsletter opt-ins. Review weekly; do not count cross-domain users as deduplicated unless measurement actually supports it.

## 3. Architecture and cost constraints
Use the existing Georgina Supabase project as proposed shared backend, subject to capacity and security audit. Keep WelcomeEG's existing project for its own content and subscribers. No third Supabase project. Create private `community_maps` PostgreSQL schema; expose only explicitly approved public projections and narrow RPC/Edge Function endpoints. Do not expose private schema wholesale through PostgREST. Use separate named clients for local site data and mapping data. Both sites render a shared versioned frontend module with site-specific configuration. Use Leaflet, OpenStreetMap-compatible tiles, attribution and a configurable tile provider. Public OSM tile servers are best-effort and subject to usage policies; no bulk downloads or offline prefetch. Select a compliant geocoding provider; public Nominatim must not be used for client-side autocomplete, bulk requests or excessive traffic. Cache results, throttle and allow manual pin placement. Use provider abstraction for routing and geocoding; no paid API by default. For MVP export ordered waypoints to external navigation; check provider waypoint limits and split routes when necessary. Never imply estimated route durations are verified without a routing result.

Use GitHub Actions and existing static hosting for public GeoJSON, thumbnails and indexable pages. Publish from an allowlisted projection only. Private pending photos in a dedicated storage bucket. Public images compressed to WebP, 1200px max, target 100–150 KB; thumbnails 400px. Strip EXIF, validate decoded image type and dimensions, reject SVG and oversized files. Use immutable versioned assets and short-lived manifest caching. On urgent removal, invalidate or replace public data and purge affected images/pages; document residual browser/search cache risk. If publication fails, retain last safe snapshot except for urgent takedowns, which must fail closed (disable affected listing or snapshot). Track publication status and alert admin. Do not put pending data in GitHub history or public artifacts.

Before implementation audit actual database size, storage, egress, function invocation, email and CI limits for both projects. Estimate incremental load; use 70% warning and 85% action thresholds as configurable defaults. Example: 1000 displays × 2 × 150 KB = 300 MB photo storage; 10,000 sessions × 10 thumbnails × 30 KB = 3 GB transfer. Existing usage is additional. No guarantee of zero cost. Prefer shared hosting for public assets, pagination, lazy loading, viewport queries and caching. Set upload and request budgets. If quota risk exists, propose alternatives before spending.

## 4. User experience
Public pages: regional map, list view, local community landing pages, display detail, neighbourhood detail, curated tours, submission, report/removal, privacy and terms. Map defaults to the host municipality but allows all-region view. Use distinct icons for homes, streets, neighbourhoods, public attractions and sponsors; cluster markers at low zoom. Filters: municipality, display type, music, animated, traditional, inflatables, viewing hours, recently confirmed, accessibility notes and free/public viewing. Search by community or street; never expose pending addresses. Provide list alternative to map, keyboard navigation, accessible labels, adequate contrast, mobile touch targets, reduced-motion support and clear empty/loading/error states. Aim WCAG 2.2 AA. No account needed to browse. No location permission until requested for a specific action; allow manual alternatives.

Display card: approved address or approximate location per consent, photos, description, viewing dates/hours, last confirmed, features, directions, share, favourite, vote and report. No resident names, contact details or raw GPS metadata. Neighbourhood card: street/area, verified count, recent confirmation, representative consented photos, recommended entry point on public road, approximate visit duration and safety notes. Do not claim all houses are decorated. Distinguish user-submitted facts from estimates. Favourites stored locally without login initially.

## 5. Submission and abuse prevention
Flow: choose homeowner or community nomination; enter address or drop pin; confirm municipality and display type; upload at least one recent photo; enter viewing hours/date range and description; verify email; complete Turnstile; submit; show pending status and reference. Optional GPS with accuracy and timestamp; compare against geocoded location (75m provisional threshold, adjust for accuracy/rural properties). GPS and camera capture are signals, not proof. Allow gallery upload and desktop submissions. Do not require photographing from private property. Ask submitter to attest accuracy and photo rights. For exact residential address publication require homeowner opt-in; third-party nominations remain private until consent obtained. Provide shareable invitation for homeowner to claim/consent; do not solicit neighbour contact details or send unsolicited messages. Self-attestation is not ownership proof; escalate disputes or suspicious claims. For street nominations use public-road location and area-level description, no unconsented exact residential markers or identifiable house photos. Remove faces/plates and private details or reject image.

Server verifies Turnstile token, expected hostname/action, authentication and rate limits. Use verified email via existing compatible auth or transactional provider; audit delivery limits and SMTP configuration before selecting. Never expose service role key. Default limits: 3 new addresses per verified identity/day, 10 per IP/day before review, 3 images per submission, 5 MB input/image; configurable. Use privacy-preserving keyed IP hash with short retention; account for shared networks. Enforce normalized address + municipality + season uniqueness and coordinate proximity review; do not merge adjacent houses automatically. Compute SHA-256 and perceptual image hash for duplicate review. Validate coordinates against municipality boundary polygons. Sanitize text, reject arbitrary HTML and remote image URLs, enforce body size, MIME and authorization. Use idempotency keys, transaction-safe counters and audit logs. Rate-limit reports, votes, verification and upload endpoints separately. No direct anonymous inserts into published tables. CORS allowlist both production domains and explicit development origins; CORS is not authentication.

Optional AI screening after MVP: detect outdoor decorations, image quality and visible house number if present; no facial recognition or claims of reliable AI-image detection. Send only necessary images to configured provider with disclosure; budget cap and manual fallback. Trust score (review priority only): verified email 15, valid address 10, GPS proximity 25, live capture signal 15, decoration screening 20, matching house number 10, trusted contributor 5. Never let score bypass consent, moderation or blocked addresses. No auto-publish for residential listings at launch.

## 6. Moderation and privacy
States: draft, pending_email, pending_review, pending_consent, approved, rejected, hidden, archived. Enforce legal transitions server-side. Central admin dashboard: queue, image preview, map/address comparison, duplicate warnings, consent evidence, approve/edit/reject, bulk archive, reports, blocked addresses, audit history, publication status, usage and sponsor controls. Admin role via verified server-side membership, MFA where available; never trust editable user metadata. Reviewer and admin permissions separate. Keep pending photos private with short-lived signed URLs. Record moderator, timestamp, reason and before/after changes without logging unnecessary PII.

Public confirmations: still decorated, not decorated, wrong location. Verified identity and one confirmation per listing per day; exclude submitter from independent confirmation count. Three independent positive confirmations earn community-confirmed label. One credible wrong-address report flags review; two independent reports may temporarily hide; protect against coordinated abuse. Homeowner removal request immediately hides pending review, with rate limiting and review of malicious reports. Maintain restricted suppression list using normalized address identifiers; do not republish without explicit resolution. Show stale badge after 14 days without confirmation; archive at season end. Default retention proposal: delete rejected/pending evidence after 30 days, raw location/IP evidence after 30 days, archive approved public data at season end and remove exact addresses/photos from public access until renewed consent. Confirm retention with operator and applicable Canadian privacy obligations. Provide contact, deletion and correction workflow; newsletter consent separate, unchecked, recorded and revocable. No claim of legal compliance without review.

## 7. Database contract
Use UUID primary keys, timestamptz UTC, created_at/updated_at, foreign keys and explicit check constraints. Use PostGIS if supported and approved; otherwise lat/lon plus indexed bounding boxes. Version migrations and provide rollback plan; no destructive down migrations against production data. Suggested tables (adapt after audit):

| Table | Essential fields / constraints |
|---|---|
| communities | id, slug unique, name, municipality, region, boundary geometry, active |
| map_types | id, slug unique, label, feature_config JSONB |
| seasons | id, map_type_id, slug, start_at, end_at, status, unique(type,slug) |
| sites | id, domain unique, default_community_id, branding/config |
| locations | id, community_id, normalized_address, private_address, lat, lon, location_kind, unique normalized property key |
| submissions | id, location_id, season_id, contributor_id, source_site_id, nomination_kind, status, features, description, evidence, idempotency_key |
| consents | id, submission_id, scope, method, granted_at, revoked_at, private evidence |
| displays | id, location_id, season_id, submission_id, slug, public precision, title, description, features, viewing_hours, status, last_confirmed_at; unique(location,season) |
| photos | id, submission_id, display_id nullable, private_key, public_key nullable, sha256, perceptual_hash, status, alt_text |
| contributors | id, auth_user_id unique, trust_level, status; no public email |
| votes | id, display_id or neighbourhood_id, contributor_id, season_id, category, unique voter/target/category/season |
| verifications | id, display_id, contributor_id, outcome, created_at, unique daily confirmation key |
| reports | id, display_id, reporter_id nullable, reason, status, private details |
| neighbourhoods | id, community_id, season_id, slug, label, geometry, public entry point, status, last_confirmed_at |
| neighbourhood_members | neighbourhood_id, display_id, unique pair |
| tours | id, season_id, slug, start_community_id, title, duration_estimate, status, route_provider, generated_at |
| tour_stops | tour_id, position, target_kind, target_id or public waypoint, unique(tour,position) |
| sponsors | id, season_id, site_id nullable, business name, public location, placement, link, active dates, status |
| blocked_addresses | restricted normalized property key, reason, expiry nullable |
| moderation_log | actor_id, target_type/id, action, reason, timestamp |
| rate_limits | scoped hashed key, window, count, expiry |
| publication_jobs | id, version, status, attempts, error summary, timestamps |

Index season/status/community, spatial coordinates, normalized addresses, photo hashes, report status and vote targets. Add RLS policies and explicit grants; test anonymous, contributor, reviewer and admin roles. Public projection contains only approved, in-season, consented fields. No email, private address, evidence, IP or contributor identifiers. Revoke default grants as appropriate. Any SECURITY DEFINER function must use fixed safe search_path, schema-qualified names and restricted EXECUTE grants. Aggregate counts server-side; no public raw vote data.

## 8. API contract
Implement versioned endpoints or equivalent RPCs with documented JSON schemas, validation and consistent errors (400 invalid, 401 unauthenticated, 403 forbidden, 409 duplicate, 429 throttled, 503 unavailable). Never return stack traces or private fields.

- GET /v1/maps/manifest?season=&community= — version, snapshot URLs, updated timestamp.
- GET /v1/displays/:slug — approved public detail only; 404 for hidden/private.
- POST /v1/submissions — verified identity, Turnstile, address, pin, photo references, features, consent declaration, source site, idempotency key; returns pending reference.
- POST /v1/uploads/authorize — short-lived scoped upload authorization; finalize only after validation.
- POST /v1/consents/confirm — expiring single-use token, scope and revocation instructions.
- POST /v1/votes and /v1/verifications — verified identity, target, category/outcome; enforce uniqueness.
- POST /v1/reports and /v1/removals — rate-limited, privacy-preserving acknowledgement.
- POST /v1/tours/plan — starting community or transient coordinates, duration, preferences; returns ordered approved stops and estimated travel/visit time or explicit unavailable status.
- Admin endpoints: list pending, transition status, manage consent, suppress address, publish snapshot, manage tours/sponsors, audit/usage.

## 9. Neighbourhood discovery and routing
Support manually nominated streets as well as automatic clusters of consented displays. Start with DBSCAN or distance-based grouping (initial radius 150–250m configurable, min 3 distinct properties); account for street connectivity and rural density. Do not combine across water, highways or disconnected roads solely on straight-line distance. Admin can split/merge/name clusters. Suggested labels: 3–5 festive street, 6–10 hotspot, 11–20 neighbourhood, 21+ destination. Count only active approved displays; independently verified street nominations can appear without fabricated house counts. Recompute after approval/removal and nightly; retain stable slugs. Publish coarse cluster polygons and safe public entry points. Avoid ranking by density alone; consider recency and visitor confirmations.

Tour planner: start community, 30/60/90/120 minutes, local/regional radius, preferred features, optional business stops, loop or one-way. Filter active displays by viewing hours and date. Prefer neighbourhoods and destination displays; avoid repeated stops. Use actual road travel times when available, include viewing buffers, respect duration and provider limits. If no routing provider configured, offer curated ordered stops with clearly labelled approximate/no duration and external navigation. No navigation through private driveways; advise passengers to operate phones, obey parking rules and avoid blocking roads. Save/share tour URL without embedding precise user starting location. Curated routes can be edited centrally. Sponsor placements labelled and never override safety or route relevance.

## 10. Traffic and monetization
The detailed mandatory SEO requirements in section 17 extend this section and apply throughout all delivery phases.
Each domain has unique local editorial landing page and local navigation. Suggested paths /christmas-lights/, /christmas-lights/keswick/, /christmas-lights/sutton/, /christmas-lights/jacksons-point/, /christmas-lights/pefferlaw/ and equivalent Holland Landing, Sharon, Queensville, Mount Albert pages. Generate static HTML with meaningful text, title, description, canonical, Open Graph, sitemap entries and accessible list of approved displays. Assign one canonical domain for each shared detail/tour; link between sites. No thin or duplicate pages; noindex empty/archived detail pages, keep evergreen campaign hubs live. Never expose unconsented addresses in metadata. Use accurate structured data only; no fake ratings or inappropriate event markup.

Traffic features: new this week, recently confirmed, top displays, neighbourhood leaderboards, shareable route cards, weekend tour recommendations, weather link using existing site integration, nearby dining/sales/events links, local newsletter signup. Voting one verified identity per category/target/season; use transparent rules and minimum sample thresholds. No paid residential ranking. Share graphics only from consented images. Social automation uses existing Facebook publishing workflow if available; dedupe by campaign/content/version, require approval initially, link to canonical page, no automated spam in groups. Weekly editorial schedule: Monday favourites, Tuesday display, Wednesday neighbourhood, Thursday new listings, Friday weekend tour, Saturday weather/tour, Sunday leaderboard.

Sponsor packages proposed CAD/season: presenting 500, community 150, award 100, featured business stop 75, business marker 50. Configurable; no payments required in MVP, manually manage invoicing and placements. Track impressions/clicks with privacy-conscious analytics. Later digital passport: stamps at public locations or merchant QR codes, not private homes; reward redemption integrated only after reviewing existing wallet architecture. Contest rules, eligibility, privacy and prize mechanics require operator/legal approval before launch.

## 11. Configuration and repository layout
Suggested module layout (adapt to existing repo):
```
community-maps/
  src/{components,pages,map,api,config,types,utils}/
  admin/
  supabase/{migrations,functions,tests}/
  scripts/{publish,cluster,archive,seed-dev}/
  tests/{unit,integration,e2e}/
  docs/{setup,security,moderation,deployment,rollback,operations}/
  .env.example
  README.md
```
Config: SITE_ID, SITE_DOMAIN, DEFAULT_COMMUNITY, CAMPAIGN_SLUG, MAP_API_URL, MAP_SUPABASE_URL, MAP_SUPABASE_PUBLISHABLE_KEY, TILE_URL, TILE_ATTRIBUTION, TURNSTILE_SITE_KEY, PUBLIC_SNAPSHOT_URL, FEATURE_FLAGS. Server-only secrets: service role key, Turnstile secret, email provider credentials, geocoding/routing keys, publishing credentials, rate-limit hash secret. Store in existing secret managers/GitHub Actions; never commit real values. Use separate development/staging settings; local Supabase or isolated test schema with synthetic data, not a third hosted project. Feature flags for submissions, voting, tours, AI, sponsors, passport and each campaign/site.

## 12. Delivery phases and gates
Phase 0 (0.5–1 day): repository audit, quotas, existing auth/newsletter/deployment, confirm domains, consent policy, providers and migration plan. Deliver plan and request approval before production changes.
Phase 1 (1–2 days): schema/RLS, map/list, site configuration, private submissions, photo validation, email/Turnstile, moderation, removal, basic directions. Gate: end-to-end approval and takedown on both sites, no private leaks.
Phase 2 (1–2 days): cached publication, static SEO pages, neighbourhood nomination/clustering, confirmations, sharing, analytics, newsletter integration. Gate: snapshots safe, both brands working, cluster tests, search pages validated.
Phase 3 (1–2 days): curated tours, optional route planning, voting, sponsors, social publishing integration. Gate: accurate routing caveats, abuse tests, sponsor labels, opt-in flow.
Phase 4 (later): passport, trusted scouts, AI screening, additional municipalities and map types. Gate: cost/benefit review and privacy/contest approval.
Target public MVP early December 2026 if dependencies permit; do not sacrifice consent or security to meet date. Estimates are provisional. Launch with a small set of real consented listings and curated routes; recruit 5–10 scouts, local groups and merchants. Archive around January 7 or configured season end. Keep campaign landing pages active year-round.

## 13. Test and acceptance checklist
- Anonymous users cannot read pending submissions, private photos, consent, email, raw votes or exact unconsented addresses.
- Forged/expired CAPTCHA, unverified email, replayed idempotency token, cross-site origin and privilege escalation attempts handled correctly.
- Duplicate normalized address, near-identical photos, out-of-boundary coordinates, malformed images, oversized uploads and XSS payloads rejected or flagged.
- Neighbour nomination never publishes exact address without consent; removal immediately suppresses both sites and public artifacts; blocked address cannot be silently resubmitted.
- Approved marker appears on both sites with local branding and correct attribution; hidden/expired markers absent from map, list, detail, sitemap and tour.
- Concurrent voting/submission requests cannot bypass uniqueness or limits; independent confirmation count excludes submitter.
- Cluster counts accurate; disconnected roads and sparse rural cases reviewed; no fabricated listings.
- Routing handles no results, provider outage, closed displays, duration and waypoint limits; no invented travel times.
- Mobile iOS/Android, desktop, keyboard and screen-reader smoke tests; GPS denied, slow network, image failure and empty map handled.
- Existing site news/events/subscribers and deployment unaffected; local newsletter consent routes to correct site.
- Load test representative traffic with mocked external services; verify caching, quota monitoring and no excessive tile requests.
- CI runs lint, typecheck, unit, integration and end-to-end tests; secrets scan; dependency audit; migration review. Document failures, not just successes.

## 14. Deployment and operations
Provide exact commands after repo audit, migration order, environment variable matrix for both sites, local setup, admin provisioning, smoke tests and rollback. Backup database before approved migration; verify restore approach under existing plan. Deploy backend additive changes first, then frontend behind feature flags; validate staging, enable one site then the second. Roll back frontend via previous build, disable submissions via server flag, preserve data; use corrective migration rather than destructive rollback. Maintain emergency hide-all switch and takedown runbook. Monitor failed jobs, quota, spam and stale displays daily during campaign. Schedule cleanup, archive and snapshot jobs with idempotency, retries and concurrency locks. Document who owns moderation and incident response.

## 15. Required handoff deliverables
Working module, SQL migrations and RLS tests, API/Edge Functions, admin dashboard, site config examples, static publisher, test suite, CI workflow, README, architecture diagram, data dictionary, privacy/security notes, moderator guide, deployment and rollback guide, cost/usage worksheet, launch checklist and HANDOVER.md listing completed work, exact commands, known issues and remaining decisions. Do not claim a feature is complete unless tested. Do not invent repository access, credentials, usage figures or production deployment results.

## 16. Start instruction for Antigravity
Read section 17 as mandatory scope; include SEO audit and acceptance gates in the implementation plan.
Read this file in full. Inspect the existing Georgina repository and identify the WelcomeEG integration path. Return a concise audit and phased implementation plan with file-level changes, database migration strategy, security boundaries, provider choices and estimated quota impact. Then implement Phase 1 in a feature branch using local/test infrastructure. Ask for approval before production migrations, deployment or paid services. Continue phases only after acceptance gates pass. Preserve all existing site functionality.

## 17. Mandatory SEO and organic growth implementation

This section extends section 10 and is part of the core acceptance criteria, not an optional post-launch enhancement. Build an SEO publishing engine with an interactive mapping layer. Preserve existing website SEO, URLs and publishing workflows. Privacy and consent rules in sections 5–6 override all SEO requirements.

### 17.1 Competitive audit and keyword strategy
During Phase 0, inspect actual search results for both municipalities on mobile and desktop, record date/location, ranking URLs, content coverage, freshness, backlinks where accessible, and feature gaps. Preliminary competitors to validate: https://yorkhappening.ca/christmas-lights-york-region and https://activeparents.ca/map-of-christmas-lights/. Do not assume competitor features or rankings remain current. Audit both sites' Search Console coverage, existing sitemaps, robots rules, canonical URLs and organic performance where authorized. Do not invent search volumes, backlink metrics or ranking forecasts. Use free Search Console and available keyword tools first; paid tools require approval.

Prioritize Georgina, Keswick, Sutton, Jackson's Point, Pefferlaw, East Gwillimbury, Holland Landing, Sharon, Mount Albert and Queensville. Expand to Newmarket and Bradford only when verified coverage supports it, then Aurora and wider York Region. Target search intent clusters: Christmas lights near me; Christmas lights [town]; best decorated houses; decorated neighbourhoods; free family Christmas activities; where to see Christmas lights tonight; Christmas lights with music; Christmas lights map; Christmas driving tours near Newmarket/Toronto. Use natural Canadian English. Do not create separate pages for every keyword variation or claim coverage of locations without listings.

### 17.2 URL ownership and indexable information architecture
Maintain a content registry with content_id, content_type, campaign_id, community_id, canonical_domain, canonical_path, indexability, content_hash, published_at and substantive_modified_at. Assign one primary URL per shared detail, tour or regional editorial guide. Both sites may show all approved markers, but local hubs must have distinct useful content and self-canonicals. If an identical detail is served on both domains, prefer linking to its primary URL or redirecting; use cross-domain canonical only where duplication is unavoidable. Do not canonicalize genuinely different local pages to the regional hub. Confirm WelcomeEG's production domain before generating absolute URLs.

| Content | Owner / path |
|---|---|
| Regional guide | WelcomeGeorgina /christmas-lights/region/ (proposed) |
| Georgina hub | WelcomeGeorgina /christmas-lights/ |
| East Gwillimbury hub | WelcomeEG /christmas-lights/ |
| Community guides | Owning municipality domain /christmas-lights/{community}/ |
| Neighbourhood guide | Owning domain /christmas-lights/neighbourhoods/{slug}/ |
| Curated tour | Owning domain /christmas-lights/driving-tours/{slug}/ |
| New displays and best neighbourhoods | Each domain's distinct local collection |
| Individual display | One owner /christmas-lights/displays/{opaque-slug}/, only if consent and sufficient content |

Never encode a residential address in a URL. Keep stable evergreen paths without year suffix; update year in title/content when season actually changes. Use crawlable HTML links between hubs, communities, neighbourhoods, tours, relevant events, dining and merchant pages. Do not index arbitrary map filters, search results, personalized routes or parameter combinations. Keep useful evergreen hubs indexable; exclude thin, empty or duplicate generated pages from sitemap and apply noindex where appropriate. Private content must be access-controlled, not merely noindexed. Removed residential details must return 404/410 or a safe non-identifying replacement when appropriate; never redirect all removals to unrelated hubs.

### 17.3 Static publishing and page quality
Extend existing Python/GitHub Actions publishing pipeline if compatible. On approval, update affected HTML pages, GeoJSON, thumbnails, rankings, internal links and sitemap atomically using approved public projections. Debounce normal updates; urgent removal bypasses queue and purges both domains. Use deterministic templates, content hashes, incremental builds, retries and publication logs. Do not write sensitive data to public artifacts or repository history. Serve meaningful HTML without JavaScript; progressively enhance with Leaflet. Generate unique title, H1, description, canonical, Open Graph and social card metadata. Example title: Best Christmas Lights in Keswick 2026 – Map & Driving Tours. Only claim verified features that exist.

Community template: local introduction, active map and accessible list, verified display count and last confirmation, decorated streets/neighbourhoods, recently added displays, curated 30/60-minute tours where routing supports duration, viewing hours, public-road safety, local dining/hot chocolate and events, adjacent communities, useful FAQs, submission CTA and optional newsletter signup. No invented text, counts, hours or routes. Require editorial quality gate before indexing; proposed starting threshold for generated community pages is three consented active displays or substantive independently useful local editorial content, not a Google rule. Individual display pages require separate publication consent and meaningful original content; otherwise use map cards only. Never generate scaled generic AI articles or doorway pages.

### 17.4 Proprietary Christmas Neighbourhood Index
Add configurable ranking methodology: display concentration 30%, community ratings 25%, display quality/variety 20%, recency 15%, viewing accessibility 10%. Normalize each component to 0–100, document inputs and weights, handle missing values explicitly (renormalize available components only above minimum evidence threshold), use minimum independent vote count and shrink small samples toward neutral. Do not infer accessibility from photographs; use verified notes. Count distinct approved active displays, avoid duplicate houses, consider road connectivity and rural density. Area nominations without homeowner consent must remain non-identifying. Publish methodology, sample size, last update and tie-break rules; mark insufficient evidence unranked. Sponsors cannot buy rank. Store versioned score snapshots and test deterministic ranking, stale/withdrawn records and vote manipulation. Initial weights are proposed, not validated. Generate shareable neighbourhood pages and editorial stories only from actual statistics.

### 17.5 Images, structured data and performance
Use consented original photos; strip EXIF, blur identifying details where necessary, descriptive non-address filenames, accurate alt text, captions, responsive srcset, dimensions, WebP and lazy loading below fold. Avoid lazy loading primary LCP image. Include eligible public images in sitemap. Generate JSON-LD matching visible content: WebSite, Organization, BreadcrumbList, CollectionPage, ItemList, ImageObject, Article; TouristTrip for actual curated routes, Event only for genuine scheduled public events, Place only for appropriate consented public locations. No fake ratings, residential LocalBusiness markup or promise of rich results. Validate syntax and Google-supported rich-result eligibility separately.

Targets at 75th percentile of real mobile/desktop visits where data available: LCP <=2.5s, INP <=200ms, CLS <=0.1. Use lab tests before launch (not proof of field performance). Defer map JS, reserve map/image dimensions, paginate lists, cache public snapshots and avoid unnecessary third-party scripts. Test HTML without JS, mobile usability, status codes, canonical consistency, robots directives, sitemap URLs and image loading. Merge with existing sitemap or sitemap index; only include canonical indexable 200 URLs, accurate lastmod on substantive changes. Submit each domain's sitemap in Search Console after authorized deployment. Do not use Google's restricted Indexing API for ordinary listings.

### 17.6 Distribution, backlinks and recurring traffic
Offer optional embeddable map with configurable community, approved public snapshot, responsive iframe, accessible fallback link, natural attribution and link to full map. No forced keyword-rich backlinks; sponsored links marked appropriately. Recruit local municipalities, libraries, chambers, tourism resources, news outlets, family blogs, community associations, realtors, service clubs, radio and merchants for editorial coverage; no purchased links or automated outreach spam. Create a press kit with approved photos, methodology, campaign facts and contact. Publish shareable tours, neighbourhood cards and leaderboard graphics; integrate existing Facebook workflow and local newsletter with distinct consent. Link from map to relevant events, weather, dining, sales and merchant offers. Never gate map access behind signup.

Editorial cadence: new displays on approval; recent confirmations and rankings daily when data changes; tonight's tour and weather when reliable; weekend tours and newsletter weekly; annual winners after season. Generate factual stories such as number of new displays this week or most popular tour only when supported by actual data and adequate sample. Preserve editorial review initially. Keep evergreen hubs live off-season with upcoming registration, consented non-identifying historical photos, aggregate statistics and winners where permitted. Expire active markers and remove withdrawn information from all controlled outputs. Reuse architecture for Halloween, skating, garage sales, farm stands, maple syrup destinations and beaches subject to appropriate verification and coverage.

### 17.7 Analytics and SEO dashboard
Use existing GA4 and Search Console properties per domain where authorized; do not create duplicate tags. Start with native dashboards and export/import if API integration is not ready; later add read-only API dashboard with least privilege and cached queries. Track impressions, clicks, CTR, average position, indexed pages, query/page/device trends, organic landing sessions, repeat visits, tour starts, directions clicks, shares, approved submissions, newsletter opt-ins and merchant referrals. Use event names such as map_view, display_submit_success, tour_generate, directions_click, share_click, newsletter_signup_success and merchant_click; never send exact residential addresses, emails, raw GPS or private submission data to analytics. Distinguish actual conversion success from button clicks. Respect consent settings; do not assume cross-domain deduplication. Establish baseline in Phase 0, set targets after audit, compare weekly and year-over-year. Track organic traffic separately from social/referral. No fabricated dashboard metrics.

### 17.8 Delivery gates and launch schedule
- Phase 0: competitor/keyword/indexing audit, domain ownership matrix, existing publishing and analytics review, SEO implementation plan.
- Phase 1: publish useful evergreen municipality hubs as early as approved, HTML-first architecture, metadata, privacy controls, crawlable links; no empty indexable generated pages.
- Phase 2: static publisher, sitemap/image sitemap, canonical registry, neighbourhood index, local guides, sharing and analytics events. Test both domains and urgent takedowns.
- Phase 3: curated tour pages, editorial automation, embeddable map, sponsor disclosures, outreach kit and SEO reporting.
- Phase 4: seasonal expansion, deeper analytics dashboard and optimization based on real results.

Proposed 2026 calendar (subject to approval and readiness): Nov 24–27 hubs; Nov 27–30 sitemap submission and contributor recruitment; Dec 1–5 populated map/community guides; Dec 5–10 outreach; Dec 10–15 tours/rankings; Dec 15–24 daily factual updates; Jan 2027 campaign results and safe archive; Oct 2027 reactivate. Dates are targets, not guarantees; do not deploy without approval or sacrifice privacy/security. Organic indexing may take longer than this season; use community outreach and social distribution in parallel.

SEO acceptance tests: unique indexable titles/canonicals, no duplicate primary content across domains, meaningful no-JS HTML, correct sitemap/lastmod, valid structured data, responsive images, no private data in HTML/JSON-LD/OG/GeoJSON/analytics, withdrawn listing purged from both sites and sitemaps, noindex rules effective, existing site URLs and sitemaps preserved, performance regression checks, verified conversion events, no invented data. Deliver SEO_AUDIT.md, SEO_URL_REGISTRY.csv, SEO_PUBLISHING.md, SEO_TEST_REPORT.md, outreach kit and campaign reporting template. Reference Google Search Central documentation for JavaScript SEO, spam policies, canonicalization, sitemaps, structured data and Core Web Vitals; validate current guidance during implementation. Ranking and traffic are not guaranteed.
