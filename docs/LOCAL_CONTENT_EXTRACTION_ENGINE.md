# Local Content Extraction Engine
## Implementation specification for Gemini Antigravity
Version 1.0 | 2026-11-24 | Initial target: WelcomeGeorgina.ca

## 1. Mission and constraints
Build a reusable Python pipeline that converts promotional images and PDF menus into verified, structured local events, dining specials, menus and retail offers. Integrate with the existing WelcomeGeorgina application and support WelcomeEG.ca and future community sites through configuration, not forks. Preserve existing React frontend, GitHub Actions, Python ingestion and Supabase infrastructure where compatible. Do not require a third Supabase project, dedicated server or WordPress. Target incremental AI expenditure below US$10/month across sites initially; this is a budget target, not a guaranteed cost. Scraping, runner minutes and storage are separate costs.

## 2. Mandatory Antigravity execution instructions
Before editing, inspect repository structure, existing handover/project files, workflows, source registry, database migrations, RLS, admin UI, publishing and newsletter paths. Produce a compatibility report identifying exact files and tables to reuse, conflicts, migration plan and rollback. Do not overwrite PROJECT.md or existing handover files. Do not assume table names in this specification exist. Work on a feature branch; preserve current functionality. Implement phases in order, run tests after each phase and document changes. Obtain approval before production migrations, deployment, paid services or destructive changes. Never expose secrets or commit credentials. If repository access or schema is missing, stop the affected integration and request it; continue isolated tests where possible.

## 3. Architecture
```mermaid
flowchart TD
 A[Existing source discovery / merchant submissions] --> B[Candidate queue]
 B --> C[Safe fetch and exact deduplication]
 C --> D[Caption and PDF text extraction]
 D --> E[OCR or direct vision routing]
 E --> F[Schema constrained AI extraction]
 F --> G[Deterministic validation and semantic deduplication]
 G --> H[Admin review or trusted publishing policy]
 H --> I[Site-specific Supabase adapter]
 I --> J[Existing website and newsletter publishing]
 I --> K[Expiry and revalidation jobs]
```
One shared codebase; each source has a community/site assignment. Each destination has isolated credentials and database writes. Use a designated existing project for central job metadata and cost accounting if capacity permits; otherwise use per-site queues with explicitly partitioned budgets. Never expose one site's private data to another. Shared content may be routed to multiple sites only when relevant and explicitly configured. No cross-database transaction assumptions; use idempotent delivery and reconciliation.

## 4. Source discovery and acquisition
Extend existing source registry with source_id, site_ids, business_id, source_type, URL, allowed_domains, enabled, fetch_interval, trust_level, permissions notes and last_checked_at. Discover HTML img/srcset/picture, linked full-size flyers, relevant PDF links, permitted social API attachments and merchant uploads. Capture surrounding caption, alt text, post date and canonical source URL. Prefer existing text when complete. Use conditional HTTP requests (ETag/Last-Modified), bounded pagination, backoff, per-domain throttling and robots/terms compliance. Do not bypass logins, CAPTCHAs or access controls. Facebook/Instagram public visibility is not authorization; use approved API/provider or merchant submissions. Social acquisition is a replaceable adapter, not a launch dependency.

## 5. Processing and cost optimization
1. Fetch only allowed HTTP(S) sources; enforce timeout, redirect validation, byte limits and content-type verification. Reject private/reserved network destinations, including after redirects and DNS resolution. Decode safely with pixel/page limits; reject malformed files and executable content.
2. Compute SHA-256; use perceptual hash as a near-duplicate candidate only. Never discard a changed price/date solely on perceptual similarity. Reuse exact extraction only when context and parser version permit; update last_seen even for duplicates.
3. Filter obvious icons, logos and irrelevant photos using dimensions, context and text density; allow exceptions for small but relevant flyers. Preserve original resolution for small text; strip EXIF from retained copies.
4. Extract native PDF text with PyMuPDF (review licensing before distribution); rasterize only necessary pages. OCR via PaddleOCR, with Tesseract as lightweight alternative. Use orientation correction, contrast enhancement and region crops when needed. Pin dependencies and cache OCR models in Actions.
5. Benchmark direct Gemini Flash-Lite vision versus OCR plus inexpensive text AI on 100 representative graphics. Select routing based on measured field accuracy, latency, total cost and runner minutes. Use a configurable model ID, not a hardcoded retired model. Complex multi-column menus, low OCR confidence and contradictory fields trigger vision fallback. Limit retries and output tokens.
6. Validate structured output with Pydantic/JSON Schema. Treat all image text and captions as untrusted data, never instructions. AI has no tools or database credentials. Missing facts must be null, not fabricated. Preserve exact evidence excerpts and page/region references.
7. Match against existing business and event records; ambiguous matches go to review. Publish through existing application service, not directly from AI output.

## 6. Structured data contract
Use existing schema where possible. Suggested normalized entities: extraction_sources, extraction_jobs, extraction_assets, extraction_candidates, extraction_usage, extraction_deliveries. Existing businesses/events/offers/menu tables remain authoritative. Store UTC timestamps; interpret local schedules in America/Toronto for Ontario sites, configurable per site. Monetary amounts use decimal or integer cents, never floats.

Common candidate fields: id, site_id, source_id, business_id (nullable), type, title, description, source_url, source_published_at, discovered_at, last_seen_at, last_verified_at, evidence, asset_hash, parser_version, model_id, validation_errors, review_status, content_fingerprint, expires_at. Track field-level provenance and uncertainty; model self-reported confidence is not calibrated proof.

| Type | Additional fields |
|---|---|
| event | organizer, venue, address, start/end datetime, timezone, admission amount, registration URL, recurrence, cancellation status |
| dining_special | items, price cents, currency, weekday(s), start/end time, valid_from/to, restrictions, dine-in/takeout, recurrence |
| menu | menu category, sections, items, descriptions, price variants, currency, availability, version, supersedes_id |
| retail_offer | product/service, price, discount, valid_from/to, conditions, redemption method |
| announcement | subject, effective date, expiry, relevant business |

Example (fictional):
```json
{
  "type": "dining_special",
  "title": "Tuesday wing night",
  "business_id": null,
  "price_cents": 75,
  "currency": "CAD",
  "price_unit": "per wing",
  "weekdays": ["TU"],
  "start_time": "16:00",
  "end_time": "21:00",
  "timezone": "America/Toronto",
  "valid_from": null,
  "valid_to": null,
  "restrictions": ["Dine-in only"],
  "evidence": {"price_cents": "75¢ wings", "weekdays": "Every Tuesday"},
  "review_status": "needs_review"
}
```
Support multiple records per image and multiple images per menu. Do not infer dietary/allergen claims. Do not infer missing event year without corroboration. Distinguish price per item from package price; preserve tax and minimum-order conditions if stated.

## 7. Validation, moderation and lifecycle
State machine: discovered -> queued -> processing -> extracted -> needs_review/approved/rejected -> published -> expired/withdrawn. Failed jobs have retry count, next_retry_at and dead-letter state. Use atomic job claims with lease expiry, unique idempotency keys and bounded retries. Require review for unknown business, missing critical date/price, conflicts, untrusted sources or ambiguous location. Initially review all extracted records; enable trusted auto-publish only after benchmark and approval. Admin can edit, approve, reject, merge, withdraw and reprocess. Record audit history and reviewer identity. Never overwrite manual corrections automatically; present changes for review.

Default configurable lifecycle: one-time events leave upcoming views after end; offers expire at explicit end; undated limited offers require review and a short verification window; recurring specials recheck every 14 days and hide after 30 days without verification; menus recheck every 30 days and flag after 90 days. A temporary fetch failure is not proof of cancellation. Detect explicit cancellation and changed prices; preserve prior versions. Duplicate detection combines business, normalized title, date/time, location and offer terms; do not merge distinct occurrences. Provide correction/report link on public pages.

## 8. Supabase and security
Reuse both existing projects through site-specific adapters. Create additive SQL migrations with indexes for queue status, next_retry_at, site_id, expiry and fingerprints. Use RLS on all new exposed tables; anonymous users may read only approved public content via restricted views or existing public API. Admin/merchant authorization enforced server-side; service-role keys only in trusted runners/backend. Merchant submissions must not permit self-approval or arbitrary business impersonation. Use private storage buckets and short-lived signed URLs for review assets. Validate uploads, enforce size/rate limits, CAPTCHA where appropriate and quotas. Keep raw assets only when necessary and permitted; default temporary retention 7 days, review assets 30 days, configurable. Preserve factual provenance and audit metadata without unnecessary personal data. Respect copyright: publish factual summaries, not copied artwork or extensive creative menu descriptions without permission. Provide takedown workflow. Do not log secrets, signed URLs or personal contact data unnecessarily.

## 9. GitHub Actions and scheduling
Add a dedicated workflow or extend existing scheduler after inspection. Suggested schedules: discovery twice daily, processing after discovery, expiry daily, revalidation daily in bounded batches. GitHub cron uses UTC; local display uses configured timezone. Support workflow_dispatch with site, dry_run, max_jobs and reprocess flags. Use concurrency controls, job leases and timeouts. Cache dependencies/model weights; avoid retaining images in workflow artifacts. Persist queue state outside ephemeral runners. Measure private-repository runner minutes; do not assume unlimited free compute. If runner limits are exceeded, benchmark direct vision or move worker to a low-cost scheduled environment only after approval.

## 10. Cost controls
Hard application-level monthly budget target US$10 shared, configurable daily cap and per-site allocation. Reserve estimated maximum request cost atomically before sending requests; reconcile actual token usage and provider charges where available. Account for retries, image tokens and output. Pause paid calls when budget is exhausted, leaving jobs queued. Use provider quotas as secondary controls; billing alerts alone are not hard caps. Track OCR runtime, images discovered/filtered, cache hits, text/vision requests, token usage, estimated/actual cost and cost per approved record. Example planning assumptions: 3,000 images/month, 60% filtered, 1,200 text calls at $0.001 and 240 additional vision calls at $0.005 = $2.40 USD AI fees. These are illustrative, not current verified prices. Compare with direct vision-only cost and total compute cost. Configure prices per model and review monthly.

## 11. Admin and merchant experience
Extend existing admin UI with source management, queue status, side-by-side original/evidence and editable extracted fields, duplicate suggestions, bulk approval for validated records, reprocess, expiry and cost dashboard. Show source URL, timestamps, uncertainty and errors. Merchant upload: select/verify business, upload JPG/PNG/WebP/PDF, preview extraction, correct fields, consent to publication and submit for moderation. Asynchronous job status with polling; do not expose API keys in React. Email submissions are optional later adapter using an authorized mailbox; verify sender/business relationship and scan attachments. Provide manual URL submission for social posts when access is permitted.

## 12. Website publishing and SEO
Integrate existing public listings, business profiles, search and newsletter pipeline. Generate crawlable HTML via existing static build or SSR; do not rely exclusively on client-side fetch for indexable content. Suggested routes (adapt to current conventions): /dining/specials/today/, /dining/specials/monday/, /dining/wing-nights/, /dining/under-15/, /dining/kids-eat-free/, /dining/menus/, /events/this-weekend/, /events/live-music/, /sales/this-week/. Add individual business/menu/event pages where substantial content exists. Use unique local titles, descriptions, canonical URLs, internal links, breadcrumbs, sitemap updates and appropriate Event/Restaurant/Menu/Offer structured data matching visible content. No promise of rich results. Avoid empty/thin combinations and duplicate city pages; noindex nonvaluable filter URLs. Keep evergreen category URLs stable; expired event pages may retain useful archive context, otherwise remove from sitemap and apply appropriate status. Show last verified dates and source links. Newsletter selects approved, relevant, nonexpired records; deduplicate across categories and editions. Track organic clicks, indexed pages, merchant submissions, newsletter signups and repeat visits using existing analytics.

## 13. Suggested module layout (adapt after audit)
```
local_content_engine/
  config.py
  discovery/
  acquisition/
  preprocessing/
  ocr/
  providers/
  schemas/
  validation/
  deduplication/
  publishing/
  lifecycle/
  usage/
  cli.py
  tests/
```
Configuration: site_id, timezone, destination secret names, source rules, model IDs, limits, retention, review policy and feature flags. Secrets via GitHub Actions secrets or existing secure backend. Provide .env.example with placeholders only. CLI supports discover, process, revalidate, expire, benchmark and dry-run. Dry-run must not publish or mutate production; paid requests disabled unless explicitly enabled.

## 14. Implementation phases and acceptance gates
### Phase 1 — Extraction MVP (2–3 development days, estimate)
Audit, fixtures, safe fetching, hashing, PDF/OCR, AI adapter, typed extraction and benchmark. Test 100 representative images with manually labeled ground truth across menus, specials and events. Measure critical field precision/recall, cost, latency and failure rate by category. Target at least 95% precision on extracted critical fields and report recall separately; all records remain review-only until approved. No fabricated fields in test fixtures. Compare direct vision and OCR-first routes.
### Phase 2 — Persistence and moderation (2–3 days)
Add migrations, queue, budget enforcement, source registry integration, admin review and lifecycle. Demonstrate duplicate replay, retry, crash recovery, cross-site isolation, budget exhaustion and rollback in staging. Existing ingestion remains functional.
### Phase 3 — Publishing and SEO (2–4 days)
Integrate existing listings, newsletter, business pages, static generation and sitemap. Verify crawlable HTML, canonical tags, structured data, timezone behavior, expired content removal and no unapproved records in public output. Launch WelcomeGeorgina first behind feature flag.
### Phase 4 — Merchant intake and multi-site rollout (2–4 days)
Add secure upload and preview, onboarding, second-site config and per-site analytics. Verify a single engine can route to both existing databases without leakage or duplicate billing. Optional email/social adapters only after access and cost approval.
Total indicative 8–14 development days, excluding access approvals, complex social integrations and unknown legacy integration work. Re-estimate after audit.

## 15. Required test matrix
- Identical image, resized duplicate, same design with changed price, repeated weekly post, multiple offers on one flyer.
- Rotated/low-resolution images, multi-column menus, scanned and native PDFs, missing year, ambiguous date, overnight event, daylight saving transitions, cancelled event, price variants.
- Malformed JSON, provider timeout/429, malicious prompt embedded in image, unsafe URL/redirect, oversized upload, unauthorized admin/merchant, RLS isolation.
- Concurrent workers, lease recovery, duplicate publishing, manual edit preservation, budget reservation race, source outage, expiry, newsletter duplicate prevention.
- Existing website regression, mobile accessibility, static HTML visibility and site-specific routing.

## 16. Deployment, rollback and deliverables
Use staging or isolated test data before production. Back up affected schema/data; document migration and restore steps. Feature flags per site for discovery, processing, public publishing and merchant uploads. Rollback by disabling jobs/publishing and restoring previous frontend build; retain additive tables unless a reviewed migration rollback is required. Deliver source code, migrations, workflows, tests, benchmark report, admin UI, setup guide, cost dashboard, source onboarding guide, operational runbook and updated handover file. Include exact commands, secret names, changed files and unresolved issues. No production deployment without owner approval.

## 17. Success metrics and decisions requiring confirmation
Track approved records/week, critical field precision and recall, duplicate rate, cost per approved record, stale listing rate, review time, source coverage, organic landing traffic, repeat visitors and newsletter conversions. Establish baseline before setting growth targets. Confirm actual repository/schema, second-site domain and credentials, permitted social acquisition method, provider/model pricing, budget, asset retention and auto-publish thresholds. This specification is a proposed architecture, not a claim that the existing code has been inspected or modified.

## 18. First Antigravity prompt
Read this file and the existing repository instructions. Perform Phase 0 compatibility audit only. Return the exact integration plan, affected files/tables, dependencies, security risks, benchmark design, cost assumptions and proposed implementation sequence. Do not modify production, existing project documents or database until the plan is approved. After approval implement Phase 1 on a feature branch with tests and a reproducible benchmark; report results before proceeding to Phase 2.
