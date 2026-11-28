# Welcome EG (`welcomeeg.ca`) — Next Session Parity Prompt

Copy and paste this prompt to start a new chat focused on bringing **welcomeeg.ca** to full parity and running the scheduled security pentest:

```text
Please read HANDOVER_2026-11-26.md in C:\Users\robel\WebProjects\welcomegeorgina-redesign and check C:\Users\robel\WebProjects\welcome-eg.

Both repos are currently at v2.17 (production_welcomeeg_version_2.17.zip and production_welcomegeorgina_version_2.17.zip), with admin-extract-media deployed to both Supabase projects (cyxomkhydsmttefanalx for EG, dtyyptbqbwvwxvtexenr for WG).

Tasks for this session:
1. Verify full parity of welcomeeg.ca against welcomegeorgina.ca:
   - Confirm SQL migration 20270115_extraction_inbox.sql has been run on welcomeeg.ca (cyxomkhydsmttefanalx) and test /staff/snap-read.html end-to-end (target business autocomplete, AI OCR extraction, saving menu/event/dining/sale).
   - Compare shared files in shared/SHARED_FILES_MANIFEST.md and recent features (York Region Lights /christmas-lights + /staff/maps.html, Corrections nav placement under Reports & Tools, Snap & Read menu item under Approvals Queue, Beginner's Guide, KnowledgeBase.jsx, and locked footer).
   - Set up Cloudflare Email Routing + Email Worker for upload@flyers.welcomeeg.ca (and upload@flyers.welcomegeorgina.ca) to insert into extraction_inbox / extraction-inbox bucket.
2. Run a full security pentest (DUE NOW — policy requires a pentest every 2 restarts or sooner after major feature/Edge Function/SQL RPC changes; admin-extract-media, snap-read.html, 20270115_extraction_inbox.sql, and Community Maps 20270108–20270112 were recently added).

Do not make unrequested cosmetic changes. Confirm you have read this and await my instructions.
```
