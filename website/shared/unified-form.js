// LOCKED FORM: All public, business portal, and admin forms are locked from accidental changes.
// You MUST ask for explicit user permission before making any future edits to this file.
/**
 * Shared Unified Form & Guided Highlighting Engine (Welcome Georgina & Welcome East Gwillimbury)
 * - Identical 5-section form across Public, Business Owner Portal, and Admin pages
 * - Absorbs Snap & Read Auto-Fill (images, PDFs, and Admin Email Inbox) right at the top
 * - Calm One-at-a-Time "Next ->" highlighting for public/owner forms
 * - ZERO required restrictions for signed-in Admins (save anytime, edit again later)
 */
(function () {
    if (window.WGUnifiedForm) return;

    const MAIN_URL = (window.GEORGINA_CONFIG && window.GEORGINA_CONFIG.MAIN_SITE_URL) || "https://welcomegeorgina.ca";
    const IS_EG = /welcomeeg\.ca/i.test(MAIN_URL);
    const SITE_DOMAIN = IS_EG ? "welcomeeg.ca" : "welcomegeorgina.ca";
    const SITE_NAME = IS_EG ? "Welcome East Gwillimbury" : "Welcome Georgina";
    const DEFAULT_COMMUNITY = IS_EG ? "East Gwillimbury" : "Georgina";
    const DEFAULT_TOWN = IS_EG ? "Holland Landing" : "Keswick";
    const DEFAULT_LOCATION = IS_EG ? "East Gwillimbury, ON" : "Georgina, ON";
    const DEFAULT_ADDRESS_PLACEHOLDER = IS_EG ? "e.g. 19466 Yonge St, Holland Landing" : "e.g. 213 The Queensway S";
    const ADMIN_FALLBACK_EMAIL = IS_EG ? "admin@welcomeeg.ca" : "admin@welcomegeorgina.ca";
    const INBOX_EMAIL = IS_EG ? "submission@welcomeeg.ca" : "submission@welcomegeorgina.ca";

    const COMMUNITIES = IS_EG
        ? ["Holland Landing", "Mount Albert", "Queensville", "Sharon", "East Gwillimbury", "Out of Area"]
        : [
            "Baldwin", "Belhaven", "Brown Hill", "Egypt", "Island Grove",
            "Jackson's Point", "Keswick", "Pefferlaw", "Port Bolster",
            "Roches Point", "Sutton", "Udora", "Virginia", "Willow Beach",
            "Georgina", "Out of Area"
        ];

    const EVENT_CATEGORIES = [
        { value: "community_events", label: "Community Gathering & Social" },
        { value: "concerts_shows", label: "Concerts & Shows" },
        { value: "workshops", label: "Workshops, Fitness & Educational Classes" },
        { value: "markets", label: "Markets, Craft Fairs & Pop-ups" },
        { value: "sports", label: "Sports, Outdoors & Recreation" },
        { value: "fundraisers", label: "Charity, Non-Profit & Fundraisers" },
        { value: "family", label: "Kids & Family Friendly" },
        { value: "arts", label: "Arts, Visual Media & Culture" },
        { value: "business_event", label: "Local Business Event & Networking" },
        { value: "news", label: "Local News, Press Release & Media Story" },
        { value: "press_release", label: "Official Business Press Release" }
    ];

    const SALE_CATEGORIES = [
        "Apparel & Fashion", "Automotive", "Beauty & Wellness", "Electronics & Tech",
        "Farm & Produce", "Fitness & Recreation", "Food & Grocery", "Gifts & Crafts",
        "Hardware & Building", "Home & Garden", "Marine & Outdoors", "Pets & Supplies",
        "Retail & Shopping", "Seasonal & Holiday", "Services & Repairs", "Other"
    ];

    const BIZ_CATEGORIES = [
        "Arts & Culture", "Automotive", "Bakery & Cafe", "Community Organization",
        "Dining & Restaurant", "Health & Wellness", "Home & Garden Services",
        "Library & Learning", "Local Business", "Marine & Waterfront",
        "Municipal Government", "Professional Services", "Recreation & Parks",
        "Retail & Shopping", "Tourism & Accommodation"
    ];

    const SERVICE_OPTIONS = ["Eat In", "Take Out", "Delivery"];

    const esc = (v) => String(v == null ? "" : v)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

    const slugify = (s) => String(s || "").toLowerCase().trim()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || ("item-" + Date.now());

    function safeHttpUrl(raw) {
        const s = String(raw || "").trim();
        if (!s) return "";
        if (/^(javascript|data|vbscript|file):/i.test(s) || /^\/\//.test(s)) return "";
        const withProto = /^https?:\/\//i.test(s) ? s : ("https://" + s);
        try {
            const u = new URL(withProto);
            if (u.protocol !== "http:" && u.protocol !== "https:") return "";
            if (!u.hostname || !u.hostname.includes(".")) return "";
            return u.toString();
        } catch (_) {
            return "";
        }
    }

    function safeImgSrc(raw) {
        const s = String(raw || "").trim();
        if (!s) return "";
        if (s.startsWith("/")) return s;
        if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(s)) return s;
        return safeHttpUrl(s);
    }

    function formatPhone(val) {
        const d = String(val || "").replace(/\D+/g, "").slice(0, 10);
        if (d.length <= 3) return d;
        if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
        return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
    }

    function normalizeBizKey(name) {
        let s = String(name || "").toLowerCase().trim();
        s = s.replace(/^the\s+/, "").replace(/\([^)]*\)/g, " ");
        s = s.replace(/\b(pub\s*&\s*restaurant|restaurant\s*&\s*bar|bar\s*&\s*grill|bar\s+and\s+grill|pub|restaurant|grill|bistro|cafe|bakery|pizzeria|bar)\b/g, " ");
        return s.replace(/[^a-z0-9]+/g, "");
    }

    function fmtIsoLabel(iso) {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
        const d = new Date(iso + "T12:00:00Z");
        return isNaN(d) ? iso : d.toLocaleDateString("en-CA", { timeZone: "UTC", day: "2-digit", month: "long", year: "numeric" });
    }

    async function compressImageFile(file, maxBytes = 150 * 1024, maxDim = 1000) {
        if (file.type === "application/pdf") {
            const buf = await file.arrayBuffer();
            const bytes = new Uint8Array(buf);
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return { dataUrl: "", base64: btoa(bin), mime: "application/pdf", bytes: file.size };
        }
        const bitmap = await createImageBitmap(file);
        let scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const qualities = [0.84, 0.72, 0.6, 0.48, 0.36];
        let blob = null;
        let targetMime = "image/webp";
        for (let pass = 0; pass < 3; pass++) {
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            for (const q of qualities) {
                blob = await new Promise((r) => canvas.toBlob(r, targetMime, q));
                if (blob && targetMime === "image/webp" && blob.type && blob.type !== "image/webp") {
                    targetMime = "image/jpeg";
                    blob = await new Promise((r) => canvas.toBlob(r, targetMime, q));
                }
                if (blob && blob.size <= maxBytes) break;
            }
            if (blob && blob.size <= maxBytes) break;
            scale *= 0.75;
        }
        const actualMime = (blob && blob.type) ? blob.type : targetMime;
        const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result || "")); fr.readAsDataURL(blob); });
        return { dataUrl, base64: dataUrl.split(",")[1] || "", mime: actualMime, bytes: blob ? blob.size : 0 };
    }

    function injectStyles() {
        if (document.getElementById("wg-unified-form-styles")) return;
        const style = document.createElement("style");
        style.id = "wg-unified-form-styles";
        style.textContent = `
            .wg-uf-overlay { position: fixed; inset: 0; z-index: 10050; background: rgba(15,23,42,0.68); display: flex; align-items: flex-start; justify-content: center; overflow-y: auto; padding: 18px 12px 40px; }
            .wg-uf-dialog { background: #ffffff; border-radius: 20px; width: 100%; max-width: 820px; box-shadow: 0 24px 60px rgba(15,23,42,0.3); overflow: hidden; border: 1px solid #cbd5e1; }
            .wg-uf-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 16px 20px; border-bottom: 1px solid #e2e8f0; background: #f8fafc; }
            .wg-uf-head h2 { margin: 0; font-size: 20px; font-weight: 900; color: #0f172a; }
            .wg-uf-body { padding: 18px 20px 22px; display: grid; gap: 16px; }
            .wg-uf-progress { padding: 12px 14px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0; display: grid; gap: 10px; }
            .wg-uf-progress-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 15px; font-weight: 800; color: #0f172a; }
            .wg-uf-chips { display: flex; flex-wrap: wrap; gap: 8px; }
            .wg-uf-chip { min-height: 44px; padding: 6px 12px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: #1e293b; font-size: 14px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
            .wg-uf-chip.is-done { background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
            .wg-uf-snap { padding: 14px 16px; border-radius: 14px; background: #eff6ff; border: 2px solid #93c5fd; display: grid; gap: 10px; }
            .wg-uf-snap-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
            .wg-uf-section { border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; background: #fff; display: grid; gap: 14px; }
            .wg-uf-sec-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; border-bottom: 1px solid #f1f5f9; }
            .wg-uf-sec-title { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 900; color: #0f172a; margin: 0; }
            .wg-uf-sec-num { width: 28px; height: 28px; border-radius: 999px; background: #00008b; color: #fff; font-size: 13px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
            .wg-uf-sec-badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; background: #f1f5f9; color: #475569; }
            .wg-uf-sec-badge.is-done { background: #dcfce7; color: #166534; }
            .wg-uf-sec-badge.is-req { background: #dbeafe; color: #00008b; }
            .wg-uf-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
            .wg-uf-goals { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px; }
            .wg-uf-goal-btn { min-height: 44px; padding: 8px 12px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: #1e293b; font-size: 15px; font-weight: 800; cursor: pointer; }
            .wg-uf-goal-btn.active { background: #00008b; border-color: #00008b; color: #fff; }
            .wg-uf-field { border-radius: 12px; transition: background 0.15s ease, border-color 0.15s ease; }
            .wg-uf-field[data-guided-state="next"] { padding: 12px 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-left: 4px solid #00008b; }
            .wg-uf-field[data-guided-state="done"] { padding: 10px 12px; background: #fff; border: 1px solid #a7f3d0; }
            .wg-uf-field[data-guided-state="autofilled"] { padding: 10px 12px; background: #f0f9ff; border: 1px solid #7dd3fc; }
            .wg-uf-field[data-guided-state="error"] { padding: 12px 14px; background: #fef2f2; border: 2px solid #dc2626; }
            .wg-uf-label-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
            .wg-uf-label { font-size: 14px; font-weight: 800; color: #1e293b; margin: 0; }
            .wg-uf-req { color: #dc2626; }
            .wg-uf-opt { color: #64748b; font-weight: 500; font-size: 13px; }
            .wg-uf-pill-next { padding: 2px 9px; border-radius: 999px; background: #00008b; color: #fff; font-size: 12px; font-weight: 900; }
            .wg-uf-pill-done { color: #047857; font-size: 12px; font-weight: 800; }
            .wg-uf-pill-ai { padding: 2px 9px; border-radius: 999px; background: #e0f2fe; color: #0369a1; font-size: 12px; font-weight: 800; }
            .wg-uf-input { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 16px; color: #0f172a; background: #fff; box-sizing: border-box; font-family: inherit; }
            .wg-uf-input:focus { outline: none; border-color: #00008b; box-shadow: 0 0 0 2px rgba(0,0,139,0.2); }
            .wg-uf-collapse-btn { width: 100%; min-height: 44px; display: flex; justify-content: space-between; align-items: center; gap: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 10px 14px; font-size: 15px; font-weight: 800; color: #0f172a; cursor: pointer; text-align: left; }
            .wg-uf-actions { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 14px; border-top: 1px solid #e2e8f0; }
            .wg-uf-btn { min-height: 44px; padding: 10px 18px; border-radius: 10px; font-size: 15px; font-weight: 800; cursor: pointer; border: 1px solid transparent; display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; }
            .wg-uf-btn-primary { background: #00008b; color: #fff; }
            .wg-uf-btn-primary:hover { background: #1e3a8a; }
            .wg-uf-btn-success { background: #047857; color: #fff; }
            .wg-uf-btn-secondary { background: #fff; color: #1e293b; border-color: #cbd5e1; }
            .wg-uf-btn-danger { background: #be123c; color: #fff; }
            .wg-uf-status { padding: 10px 12px; border-radius: 10px; font-size: 14px; font-weight: 700; display: none; }
            .wg-uf-status.ok { display: block; background: #ecfdf5; border: 1px solid #86efac; color: #065f46; }
            .wg-uf-status.err { display: block; background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; }
            .wg-uf-admin-box { padding: 14px; border-radius: 14px; background: #eef2ff; border: 1px solid #c7d2fe; display: grid; gap: 12px; }
            @media (max-width: 768px) {
                .wg-uf-label, .wg-uf-opt, .wg-uf-progress-top, .wg-uf-chip, .wg-uf-btn { font-size: 16px; }
            }
        `;
        document.head.appendChild(style);
    }

    /**
     * Enhances any static utility form (e.g. /hamper/apply.html) with the exact same
     * calm One-at-a-Time "Next ->" spotlight and mini progress bar.
     */
    function enhanceForm(formEl, options = {}) {
        if (!formEl || formEl.dataset.wgGuidedInit) return;
        formEl.dataset.wgGuidedInit = "1";
        injectStyles();
        const isAdmin = Boolean(options.isAdmin);
        const groups = Array.from(formEl.querySelectorAll(".form-group"));
        if (!groups.length) return;

        let bar = formEl.querySelector(".wg-uf-progress");
        if (!bar) {
            bar = document.createElement("div");
            bar.className = "wg-uf-progress";
            bar.style.marginBottom = "16px";
            formEl.insertBefore(bar, formEl.firstChild);
        }

        const items = groups.map((grp) => {
            const ctrl = grp.querySelector("input, select, textarea");
            const label = grp.querySelector("label");
            if (!ctrl) return null;
            grp.classList.add("wg-uf-field");
            const req = !isAdmin && (ctrl.hasAttribute("required") || (label && label.textContent.includes("*")));
            if (isAdmin) ctrl.removeAttribute("required");
            let badge = grp.querySelector(".wg-uf-inline-badge");
            if (!badge && label) {
                const row = document.createElement("div");
                row.className = "wg-uf-label-row";
                label.parentNode.insertBefore(row, label);
                row.appendChild(label);
                badge = document.createElement("span");
                badge.className = "wg-uf-inline-badge";
                row.appendChild(badge);
            }
            return { grp, ctrl, req, badge };
        }).filter(Boolean);

        function refresh() {
            let foundNext = false;
            let remaining = 0;
            for (const it of items) {
                const val = it.ctrl.type === "checkbox" ? it.ctrl.checked : String(it.ctrl.value || "").trim().length > 0;
                const valid = it.ctrl.type === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(it.ctrl.value || "").trim()) : Boolean(val);
                let st = "optional";
                if (it.req) {
                    if (valid) {
                        st = "done";
                    } else {
                        remaining += 1;
                        if (!foundNext) {
                            st = "next";
                            foundNext = true;
                        } else {
                            st = "waiting";
                        }
                    }
                }
                it.grp.setAttribute("data-guided-state", st);
                if (it.badge) {
                    if (st === "next") it.badge.innerHTML = '<span class="wg-uf-pill-next">Next &rarr;</span>';
                    else if (st === "done") it.badge.innerHTML = '<span class="wg-uf-pill-done">&#10003; Done</span>';
                    else it.badge.innerHTML = "";
                }
            }
            bar.innerHTML = isAdmin
                ? '<div class="wg-uf-progress-top"><span style="color:#00008b;">Admin Mode — No Required Restrictions (Save anytime)</span></div>'
                : remaining === 0
                    ? '<div class="wg-uf-progress-top"><span style="color:#065f46;">&#10003; Minimum details complete — ready to submit</span></div>'
                    : `<div class="wg-uf-progress-top"><span>${remaining} quick required ${remaining === 1 ? "field" : "fields"} left</span><span style="font-size:13px;color:#475569;font-weight:700;">Follow the blue <strong style="color:#00008b;">Next &rarr;</strong> highlight</span></div>`;
        }

        formEl.addEventListener("input", refresh);
        formEl.addEventListener("change", refresh);
        formEl.addEventListener("reset", () => setTimeout(refresh, 0));
        refresh();
    }

    /**
     * Opens the single identical 5-section Unified Form modal for Admin or Business Owner.
     */
    async function open(opts = {}) {
        injectStyles();
        const client = opts.client || (window.GeorginaStore && window.GeorginaStore.getClient());
        if (!client) {
            alert("Database connection is not ready yet. Please refresh the page.");
            return;
        }

        const role = opts.role === "owner" ? "owner" : "admin";
        const isAdmin = role === "admin";
        const isEdit = opts.mode === "edit" && Boolean(opts.record);
        let goal = ["event", "dining", "sale", "business"].includes(opts.goal) ? opts.goal : "event";
        const rec = opts.record || null;
        let businesses = Array.isArray(opts.businesses) ? opts.businesses : [];
        const adminEmail = opts.adminEmail || ADMIN_FALLBACK_EMAIL;

        // Ensure directory businesses are loaded for live matching
        if (!businesses.length) {
            try {
                const { data } = await client.from("directory_listings")
                    .select("id, name, slug, location, community, phone, link, category, menu_items")
                    .order("name", { ascending: true }).limit(1500);
                if (Array.isArray(data)) businesses = data;
            } catch (_) {}
        }

        // Load private admin notes if admin is editing an existing business
        let initialAdminNotes = "";
        if (isAdmin && isEdit && goal === "business" && rec?.id) {
            try {
                const { data: nRows } = await client.from("directory_listing_admin_notes").select("notes").eq("business_id", rec.id).limit(1);
                if (nRows && nRows[0]) initialAdminNotes = nRows[0].notes || "";
            } catch (_) {}
        }

        // Extract initial state
        const rawImg = String(rec?.image_url || "");
        const isPendingImg = rawImg.startsWith("pending:");
        const cleanImg = isPendingImg ? rawImg.slice(8) : rawImg;
        const initMenuSections = Array.isArray(rec?.menu_items?.sections)
            ? JSON.parse(JSON.stringify(rec.menu_items.sections)).map((s) => ({
                name: s.name || s.title || "",
                raw_text: s.raw_text || (Array.isArray(s.items) ? s.items.map((it) => [it.name, it.price ? `— ${it.price}` : "", it.description ? `(${it.description})` : ""].filter(Boolean).join(" ")).join("\n") : ""),
                items: Array.isArray(s.items) ? s.items : []
            }))
            : [];
        const initGallery = Array.isArray(rec?.gallery_urls) ? rec.gallery_urls.slice(0, 6) : [];
        const rawSvcs = Array.isArray(rec?.service_options)
            ? rec.service_options
            : (Array.isArray(rec?.menu_items?.service_options) ? rec.menu_items.service_options : []);
        const initSvcs = rawSvcs.map((s) => String(s).replace(/Dine-In/i, "Eat In").replace(/Take-Out/i, "Take Out"));

        let state = {
            title: String(rec?.title || "").replace(/^(\s*\[[^\]]*\]\s*)+/, "").trim(),
            businessName: rec ? (rec.business_name || rec.name || "") : "",
            eventCategory: (rec?.category && !["dining", "special_sale"].includes(rec.category)) ? rec.category : "community_events",
            saleCategory: rec?.sale_category || "",
            businessCategory: rec?.category || (isAdmin ? "Local Business" : ""),
            priceText: rec?.price_text || "",
            dateType: rec?.date_type || (goal === "event" ? "one_time" : "date_range"),
            dateLabel: rec?.event_date_label || "",
            startDate: String(rec?.event_start_date || "").slice(0, 10),
            endDate: String(rec?.expires_after || "").slice(0, 10),
            recurrenceRule: rec?.recurrence_rule || "",
            hours: rec?.hours || "",
            specialNotice: rec?.special_notice || "",
            specialNoticeExpires: String(rec?.special_notice_expires_at || "").slice(0, 10),
            alsoPublish: false,
            alsoPubKind: "dining",
            alsoPubTitle: "",
            location: rec?.location || "",
            community: rec?.community || "",
            link: rec?.link || "",
            summary: rec ? (rec.summary || rec.notes || "") : "",
            serviceOptions: initSvcs,
            menuSections: initMenuSections,
            menuMode: "replace",
            imageUrl: cleanImg,
            imagePending: isPendingImg,
            imageExpiresAt: String(rec?.image_expires_at || "").slice(0, 10),
            defaultImageUrl: rec?.default_image_url || "",
            galleryUrls: initGallery,
            contactName: rec?.contact_name || "",
            email: rec ? (rec.submitter_email || rec.contact_email || "") : (isAdmin ? adminEmail : ""),
            phone: formatPhone(rec?.contact_phone || rec?.phone || ""),
            status: rec?.status || "approved",
            isSpotlight: Boolean(rec?.is_spotlight),
            listingType: rec?.listing_type || "business",
            source: rec?.source || "curated",
            slug: rec?.slug || "",
            adminNotes: initialAdminNotes,
            activeInboxId: "",
            matchedBizId: rec?.directory_listing_id || null,
            menuOpen: initMenuSections.length > 0,
            photosOpen: Boolean(cleanImg || initGallery.length > 0),
            aiKeys: new Set()
        };

        // Remove any previous modal
        const old = document.getElementById("wg-unified-modal");
        if (old) old.remove();

        const overlay = document.createElement("div");
        overlay.id = "wg-unified-modal";
        overlay.className = "wg-uf-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "wg-uf-title");

        const closeModal = () => {
            document.removeEventListener("keydown", onEsc);
            overlay.remove();
        };
        const onEsc = (e) => { if (e.key === "Escape") closeModal(); };
        document.addEventListener("keydown", onEsc);
        overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });

        function goalTitle() {
            const noun = goal === "business" ? "Business Page" : goal === "dining" ? "Dining Special" : goal === "sale" ? "Sale / Deal" : "Event";
            if (role === "owner") return `Edit Business Profile, Photos & Menu`;
            return isEdit ? `Edit ${noun}` : `Add ${noun}`;
        }

        function setStatus(msg, ok = true) {
            const el = overlay.querySelector("#wg-uf-status");
            if (!el) return;
            el.textContent = msg;
            el.className = "wg-uf-status " + (ok ? "ok" : "err");
        }

        function updateGuidedUI() {
            const reqMap = isAdmin
                ? {}
                : (role === "owner"
                    ? {}
                    : {
                        businessName: true,
                        title: goal !== "business",
                        category: goal !== "dining",
                        priceText: goal === "sale",
                        location: true,
                        community: true,
                        summary: true
                    });
            let foundNext = false;
            let remaining = 0;
            overlay.querySelectorAll(".wg-uf-field[data-key]").forEach((el) => {
                const key = el.dataset.key;
                const req = Boolean(reqMap[key]);
                const val = key === "category"
                    ? (goal === "event" ? state.eventCategory : goal === "sale" ? state.saleCategory : goal === "business" ? state.businessCategory : "dining")
                    : String(state[key] || "").trim();
                const isAi = state.aiKeys.has(key);
                let st = isAi && val ? "autofilled" : "optional";
                if (req) {
                    if (val) st = isAi ? "autofilled" : "done";
                    else {
                        remaining += 1;
                        st = !foundNext ? "next" : "waiting";
                        if (!foundNext) foundNext = true;
                    }
                }
                el.setAttribute("data-guided-state", st);
                const pill = el.querySelector(".wg-uf-pill-slot");
                if (pill) {
                    pill.innerHTML = st === "next"
                        ? '<span class="wg-uf-pill-next">Next &rarr;</span>'
                        : st === "done"
                            ? '<span class="wg-uf-pill-done">&#10003; Done</span>'
                            : st === "autofilled"
                                ? '<span class="wg-uf-pill-ai">&#10024; Auto-filled</span>'
                                : "";
                }
            });
            const pTop = overlay.querySelector("#wg-uf-prog-text");
            if (pTop && !isAdmin) {
                pTop.innerHTML = role === "owner"
                    ? '<span style="color:#065f46;">&#10003; Edit any field below &mdash; all updates are optional</span>'
                    : remaining === 0
                        ? '<span style="color:#065f46;">&#10003; Ready to save</span>'
                        : `${remaining} quick required ${remaining === 1 ? "field" : "fields"} left`;
            }
        }

        function render(focusId) {
            const optTag = '<span class="wg-uf-opt">(Optional)</span>';
            const reqMark = (needed) => (!isAdmin && role !== "owner" && needed) ? '<span class="wg-uf-req">*</span>' : optTag;
            const commOpts = `<option value="">Choose community...</option>` + COMMUNITIES.map((c) => `<option value="${esc(c)}"${state.community === c ? " selected" : ""}>${esc(c)}</option>`).join("");
            const catHtml = goal === "event"
                ? `<select id="uf-cat" class="wg-uf-input">${EVENT_CATEGORIES.map((c) => `<option value="${esc(c.value)}"${state.eventCategory === c.value ? " selected" : ""}>${esc(c.label)}</option>`).join("")}</select>`
                : goal === "sale"
                    ? `<select id="uf-cat" class="wg-uf-input"><option value="">Choose category...</option>${SALE_CATEGORIES.map((c) => `<option value="${esc(c)}"${state.saleCategory === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>`
                    : goal === "business"
                        ? (role === "owner"
                            ? `<input id="uf-cat" type="text" class="wg-uf-input" value="${esc(state.businessCategory || "Local Business")}" readonly style="background:#f8fafc;color:#475569;">`
                            : `<select id="uf-cat" class="wg-uf-input"><option value="">Choose business category...</option>${BIZ_CATEGORIES.map((c) => `<option value="${esc(c)}"${state.businessCategory === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>`)
                        : `<input id="uf-cat" type="text" class="wg-uf-input" value="Dining &amp; Food Special" readonly style="background:#f8fafc;color:#475569;">`;

            const bizDatalist = businesses.map((b) => `<option value="${esc(b.name)}"></option>`).join("");

            overlay.innerHTML = `
                <div class="wg-uf-dialog">
                    <div class="wg-uf-head">
                        <h2 id="wg-uf-title">${esc(goalTitle())}</h2>
                        <button type="button" id="uf-close" class="wg-uf-btn wg-uf-btn-secondary" style="padding:6px 14px;" aria-label="Close">&times;</button>
                    </div>
                    <form id="wg-uf-form" class="wg-uf-body" novalidate>
                        <!-- Progress Bar -->
                        <div class="wg-uf-progress">
                            <div class="wg-uf-progress-top">
                                <span id="wg-uf-prog-text">${isAdmin ? '<span style="color:#00008b;">Admin Mode — No Required Restrictions (Save anytime &amp; edit again later)</span>' : 'Update any section below'}</span>
                            </div>
                            <div class="wg-uf-chips">
                                <button type="button" class="wg-uf-chip" data-jump="uf-sec-1">1. Basics</button>
                                <button type="button" class="wg-uf-chip" data-jump="uf-sec-2">2. When &amp; Where</button>
                                <button type="button" class="wg-uf-chip" data-jump="uf-sec-3">3. Details &amp; Menu</button>
                                <button type="button" class="wg-uf-chip" data-jump="uf-sec-4">4. Photos</button>
                                <button type="button" class="wg-uf-chip" data-jump="uf-sec-5">5. ${isAdmin ? "Contact & Admin" : "Contact"}</button>
                            </div>
                        </div>

                        <!-- Absorbed Snap & Read Auto-Fill -->
                        <div class="wg-uf-snap">
                            <div class="wg-uf-snap-row">
                                <div style="flex:1;min-width:220px;">
                                    <div style="font-size:14px;font-weight:900;color:#00008b;text-transform:uppercase;letter-spacing:0.04em;">&#10024; Snap &amp; Read Auto-Fill (Optional)</div>
                                    <div style="font-size:14px;color:#334155;margin-top:2px;">Snap or upload a flyer, menu, poster, or business card${isAdmin ? " (image or PDF)" : ""} to auto-fill the form below.</div>
                                </div>
                                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                    <input type="file" id="uf-snap-file" accept="${isAdmin ? "image/jpeg,image/png,image/webp,image/*,application/pdf,.pdf" : "image/jpeg,image/png,image/webp,image/*"}" style="display:none;">
                                    <button type="button" id="uf-snap-btn" class="wg-uf-btn wg-uf-btn-primary">&#128247; Snap / Upload to Auto-Fill</button>
                                    ${isAdmin ? `<button type="button" id="uf-inbox-btn" class="wg-uf-btn wg-uf-btn-secondary">&#128229; Email Inbox</button>` : ""}
                                </div>
                            </div>
                            <div id="uf-inbox-box" style="display:none;background:#fff;border:1px solid #bfdbfe;border-radius:10px;padding:10px;gap:8px;"></div>
                            <div id="uf-snap-status" style="display:none;padding:8px 12px;border-radius:10px;font-size:14px;font-weight:700;"></div>
                        </div>

                        <!-- SECTION 1: BASICS -->
                        <div id="uf-sec-1" class="wg-uf-section">
                            <div class="wg-uf-sec-head">
                                <h3 class="wg-uf-sec-title"><span class="wg-uf-sec-num">1</span> Basics</h3>
                                <span class="wg-uf-sec-badge">${isAdmin ? "Optional" : "Core Info"}</span>
                            </div>
                            ${!isEdit && role === "admin" ? `
                                <div>
                                    <div class="wg-uf-label" style="margin-bottom:6px;">Form Goal</div>
                                    <div class="wg-uf-goals" role="group" aria-label="Form Goal">
                                        <button type="button" id="uf-goal-event" aria-pressed="${goal === "event"}" class="wg-uf-goal-btn ${goal === "event" ? "active" : ""}" data-goal="event">Event</button>
                                        <button type="button" id="uf-goal-dining" aria-pressed="${goal === "dining"}" class="wg-uf-goal-btn ${goal === "dining" ? "active" : ""}" data-goal="dining">Dining Special</button>
                                        <button type="button" id="uf-goal-sale" aria-pressed="${goal === "sale"}" class="wg-uf-goal-btn ${goal === "sale" ? "active" : ""}" data-goal="sale">Sale / Deal</button>
                                        <button type="button" id="uf-goal-business" aria-pressed="${goal === "business"}" class="wg-uf-goal-btn ${goal === "business" ? "active" : ""}" data-goal="business">Business Page</button>
                                    </div>
                                </div>
                            ` : ""}
                            <div class="wg-uf-grid2">
                                <div class="wg-uf-field" data-key="businessName">
                                    <div class="wg-uf-label-row">
                                        <label for="uf-biz" class="wg-uf-label">Business / Organization Name ${reqMark(true)}</label>
                                        <span class="wg-uf-pill-slot"></span>
                                    </div>
                                    <input id="uf-biz" type="text" list="uf-biz-list" class="wg-uf-input" value="${esc(state.businessName)}" ${role === "owner" ? "readonly style='background:#f8fafc;'" : ""} placeholder="Start typing business name...">
                                    <datalist id="uf-biz-list">${bizDatalist}</datalist>
                                    <div id="uf-biz-hint" style="font-size:13px;font-weight:700;margin-top:4px;"></div>
                                </div>
                                <div class="wg-uf-field" data-key="title">
                                    <div class="wg-uf-label-row">
                                        <label for="uf-title" class="wg-uf-label">${goal === "business" ? "Tagline / Highlight" : "Title / Headline"} ${reqMark(goal !== "business")}</label>
                                        <span class="wg-uf-pill-slot"></span>
                                    </div>
                                    <input id="uf-title" type="text" class="wg-uf-input" value="${esc(state.title)}" placeholder="${goal === "business" ? "Optional tagline" : "e.g. Wednesday Wing Night"}">
                                </div>
                            </div>
                            <div class="wg-uf-grid2">
                                <div class="wg-uf-field" data-key="category">
                                    <div class="wg-uf-label-row">
                                        <label for="uf-cat" class="wg-uf-label">Category ${reqMark(goal !== "dining")}</label>
                                        <span class="wg-uf-pill-slot"></span>
                                    </div>
                                    ${catHtml}
                                </div>
                                <div class="wg-uf-field" data-key="priceText">
                                    <div class="wg-uf-label-row">
                                        <label for="uf-price" class="wg-uf-label">Discount / Price / Deal ${reqMark(goal === "sale")}</label>
                                        <span class="wg-uf-pill-slot"></span>
                                    </div>
                                    <input id="uf-price" type="text" class="wg-uf-input" value="${esc(state.priceText)}" placeholder="e.g. 20% Off, Free, $14.99">
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 2: WHEN & WHERE -->
                        <div id="uf-sec-2" class="wg-uf-section">
                            <div class="wg-uf-sec-head">
                                <h3 class="wg-uf-sec-title"><span class="wg-uf-sec-num">2</span> When &amp; Where</h3>
                                <span class="wg-uf-sec-badge">${isAdmin ? "Optional" : "Schedule & Address"}</span>
                            </div>
                            ${goal === "business" ? `
                                <div class="wg-uf-field" data-key="hours">
                                    <div class="wg-uf-label-row"><label for="uf-hours" class="wg-uf-label">Regular Hours ${optTag}</label><span class="wg-uf-pill-slot"></span></div>
                                    <input id="uf-hours" type="text" class="wg-uf-input" value="${esc(state.hours)}" placeholder="e.g. Mon–Sat 9 AM – 6 PM">
                                </div>
                                <div style="padding:12px;border-radius:12px;background:#fffbeb;border:1px solid #fcd34d;display:grid;gap:10px;">
                                    <div class="wg-uf-field" data-key="specialNotice">
                                        <div class="wg-uf-label-row"><label for="uf-notice" class="wg-uf-label" style="color:#92400e;">Special Hours / Holiday Notice ${optTag}</label><span class="wg-uf-pill-slot"></span></div>
                                        <textarea id="uf-notice" rows="2" class="wg-uf-input" placeholder="e.g. Christmas Eve Hours: 9 AM – 2 PM. Closed Dec 25.">${esc(state.specialNotice)}</textarea>
                                    </div>
                                    <div class="wg-uf-grid2">
                                        <div>
                                            <label for="uf-notice-exp" class="wg-uf-label" style="color:#92400e;display:block;margin-bottom:4px;">Notice Expiry Date ${optTag}</label>
                                            <input id="uf-notice-exp" type="date" class="wg-uf-input" value="${esc(state.specialNoticeExpires)}">
                                        </div>
                                        ${isAdmin ? `
                                            <label style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:800;color:#92400e;cursor:pointer;padding-top:22px;">
                                                <input type="checkbox" id="uf-also-pub" ${state.alsoPublish ? "checked" : ""} style="width:20px;height:20px;">
                                                <span>Also publish to Events / Dining / Sales</span>
                                            </label>
                                        ` : ""}
                                    </div>
                                    ${isAdmin && state.alsoPublish ? `
                                        <div class="wg-uf-grid2" style="padding-top:6px;border-top:1px dashed #f59e0b;">
                                            <div>
                                                <label for="uf-also-kind" class="wg-uf-label" style="display:block;margin-bottom:4px;">Publish Notice To</label>
                                                <select id="uf-also-kind" class="wg-uf-input">
                                                    <option value="dining"${state.alsoPubKind === "dining" ? " selected" : ""}>Dining Specials</option>
                                                    <option value="event"${state.alsoPubKind === "event" ? " selected" : ""}>Events Calendar</option>
                                                    <option value="sale"${state.alsoPubKind === "sale" ? " selected" : ""}>Local Store Sales</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label for="uf-also-title" class="wg-uf-label" style="display:block;margin-bottom:4px;">Notice Listing Title</label>
                                                <input id="uf-also-title" type="text" class="wg-uf-input" value="${esc(state.alsoPubTitle)}" placeholder="e.g. Special Holiday Hours">
                                            </div>
                                        </div>
                                    ` : ""}
                                </div>
                            ` : `
                                <div class="wg-uf-grid2">
                                    <div>
                                        <label for="uf-date-type" class="wg-uf-label" style="display:block;margin-bottom:6px;">Schedule Pattern ${optTag}</label>
                                        <select id="uf-date-type" class="wg-uf-input">
                                            <option value="one_time"${state.dateType === "one_time" ? " selected" : ""}>Single Day</option>
                                            <option value="date_range"${state.dateType === "date_range" ? " selected" : ""}>Date Range (Start – End)</option>
                                            <option value="multiple"${state.dateType === "multiple" ? " selected" : ""}>Multiple Dates</option>
                                            <option value="recurring"${state.dateType === "recurring" ? " selected" : ""}>Recurring (Weekly / Monthly)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label for="uf-date-label" class="wg-uf-label" style="display:block;margin-bottom:6px;">Display Date / Hours Label ${optTag}</label>
                                        <input id="uf-date-label" type="text" class="wg-uf-input" value="${esc(state.dateLabel)}" placeholder="e.g. Every Wednesday • 5 PM – 9 PM">
                                    </div>
                                </div>
                                <div class="wg-uf-grid2">
                                    <div>
                                        <label for="uf-start" class="wg-uf-label" style="display:block;margin-bottom:6px;">Start Date ${optTag}</label>
                                        <input id="uf-start" type="date" class="wg-uf-input" value="${esc(state.startDate)}">
                                    </div>
                                    <div>
                                        <label for="uf-end" class="wg-uf-label" style="display:block;margin-bottom:6px;">End / Expiry Date ${optTag}</label>
                                        <input id="uf-end" type="date" class="wg-uf-input" value="${esc(state.endDate)}">
                                    </div>
                                </div>
                                ${state.dateType === "recurring" || state.dateType === "multiple" ? `
                                    <div>
                                        <label for="uf-rec" class="wg-uf-label" style="display:block;margin-bottom:6px;">Recurrence / Extra Dates ${optTag}</label>
                                        <input id="uf-rec" type="text" class="wg-uf-input" value="${esc(state.recurrenceRule)}" placeholder="e.g. Every Friday or 3rd Thursday of every month">
                                    </div>
                                ` : ""}
                            `}
                            <div class="wg-uf-grid2">
                                <div class="wg-uf-field" data-key="location">
                                    <div class="wg-uf-label-row"><label for="uf-loc" class="wg-uf-label">Street Address / Location ${optTag}</label><span class="wg-uf-pill-slot"></span></div>
                                    <input id="uf-loc" type="text" class="wg-uf-input" value="${esc(state.location)}" placeholder="${esc(DEFAULT_ADDRESS_PLACEHOLDER)}">
                                </div>
                                <div class="wg-uf-field" data-key="community">
                                    <div class="wg-uf-label-row"><label for="uf-comm" class="wg-uf-label">Community Area ${optTag}</label><span class="wg-uf-pill-slot"></span></div>
                                    <select id="uf-comm" class="wg-uf-input">${commOpts}</select>
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 3: DETAILS & MENU -->
                        <div id="uf-sec-3" class="wg-uf-section">
                            <div class="wg-uf-sec-head">
                                <h3 class="wg-uf-sec-title"><span class="wg-uf-sec-num">3</span> Details &amp; Menu</h3>
                                <span class="wg-uf-sec-badge">Optional</span>
                            </div>
                            <div class="wg-uf-field" data-key="link">
                                <div class="wg-uf-label-row"><label for="uf-link" class="wg-uf-label">Website Link ${optTag}</label><span class="wg-uf-pill-slot"></span></div>
                                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                    <input id="uf-link" type="text" inputmode="url" class="wg-uf-input" style="flex:1;min-width:200px;" value="${esc(state.link)}" placeholder="https://yourbusiness.ca">
                                    <button type="button" id="uf-test-link" class="wg-uf-btn wg-uf-btn-secondary">Test Link &#8599;</button>
                                </div>
                            </div>
                            <div class="wg-uf-field" data-key="summary">
                                <div class="wg-uf-label-row"><label for="uf-summary" class="wg-uf-label">Description / About &amp; Terms ${optTag}</label><span class="wg-uf-pill-slot"></span></div>
                                <textarea id="uf-summary" rows="4" class="wg-uf-input" placeholder="Describe the event, special, sale, or business services...">${esc(state.summary)}</textarea>
                            </div>
                            <div>
                                <div class="wg-uf-label" style="margin-bottom:8px;">Service Options ${optTag}</div>
                                <div style="display:flex;gap:16px;flex-wrap:wrap;">
                                    ${SERVICE_OPTIONS.map((opt) => `
                                        <label style="display:inline-flex;align-items:center;gap:8px;min-height:44px;font-size:15px;font-weight:700;cursor:pointer;">
                                            <input type="checkbox" class="uf-svc" value="${esc(opt)}" ${state.serviceOptions.includes(opt) ? "checked" : ""} style="width:20px;height:20px;">
                                            <span>${esc(opt)}</span>
                                        </label>
                                    `).join("")}
                                </div>
                            </div>

                            <!-- Collapsed Optional Menu Builder -->
                            <div>
                                <button type="button" id="uf-toggle-menu" class="wg-uf-collapse-btn" aria-expanded="${state.menuOpen}">
                                    <span>${state.menuOpen ? "− Hide Menu & Price List (Optional)" : "＋ Add Menu & Price List (Optional)"}${state.menuSections.length ? ` (${state.menuSections.length} section${state.menuSections.length === 1 ? "" : "s"})` : ""}</span>
                                    <span style="font-size:13px;color:#475569;">Copy / Paste Accordion</span>
                                </button>
                                ${state.menuOpen ? `
                                    <div style="margin-top:10px;padding:12px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;display:grid;gap:10px;">
                                        ${state.menuSections.map((sec, idx) => `
                                            <div style="padding:10px;background:#fff;border:1px solid #cbd5e1;border-radius:10px;display:grid;gap:8px;">
                                                <div style="display:flex;gap:8px;align-items:center;">
                                                    <input type="text" aria-label="Menu section ${idx + 1} title" class="wg-uf-input uf-menu-name" data-idx="${idx}" value="${esc(sec.name)}" placeholder="Section title (e.g. Breakfast, Dinner)">
                                                    <button type="button" class="wg-uf-btn wg-uf-btn-secondary uf-menu-del" data-idx="${idx}" style="color:#be123c;">Remove</button>
                                                </div>
                                                <textarea rows="4" aria-label="Menu section ${idx + 1} items and prices" class="wg-uf-input uf-menu-raw" data-idx="${idx}" placeholder="Paste menu items and prices here...">${esc(sec.raw_text)}</textarea>
                                            </div>
                                        `).join("")}
                                        <button type="button" id="uf-add-menu-sec" class="wg-uf-btn wg-uf-btn-secondary" style="justify-self:start;">+ Add Menu Section</button>
                                    </div>
                                ` : ""}
                            </div>
                        </div>

                        <!-- SECTION 4: PHOTOS (Collapsed Optional Card) -->
                        <div id="uf-sec-4" class="wg-uf-section">
                            <button type="button" id="uf-toggle-photos" class="wg-uf-collapse-btn" aria-expanded="${state.photosOpen}">
                                <span>${state.photosOpen ? "− 4. Photos (Optional)" : "＋ 4. Add Photos (Optional)"}${state.imageUrl ? " — Photo attached" : ""}</span>
                                <span style="font-size:13px;color:#475569;">Main Photo, Expiry &amp; Gallery</span>
                            </button>
                            ${state.photosOpen ? `
                                <div style="display:grid;gap:12px;padding-top:6px;">
                                    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
                                        <img id="uf-img-prev" src="${esc(safeImgSrc(state.imageUrl) || "/placeholder-500x500.jpg")}" alt="Preview" style="width:76px;height:76px;object-fit:cover;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;">
                                        <div style="flex:1;min-width:220px;display:grid;gap:8px;">
                                            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                                <input type="file" id="uf-img-file" accept="image/jpeg,image/png,image/webp" style="display:none;">
                                                <button type="button" id="uf-img-pick" class="wg-uf-btn wg-uf-btn-secondary">&#128247; Upload Main Photo</button>
                                                <button type="button" id="uf-img-clear" class="wg-uf-btn wg-uf-btn-secondary">Clear Photo</button>
                                                ${isAdmin && state.imagePending ? `<button type="button" id="uf-img-approve" class="wg-uf-btn wg-uf-btn-success">&#10003; Approve Pending Photo</button>` : ""}
                                            </div>
                                            <input id="uf-img-url" type="text" aria-label="Main photo URL" class="wg-uf-input" value="${esc(state.imageUrl)}" placeholder="Or paste https://... image URL">
                                        </div>
                                    </div>
                                    <div class="wg-uf-grid2">
                                        <div>
                                            <label for="uf-img-exp" class="wg-uf-label" style="display:block;margin-bottom:4px;">Photo Expiry Date ${optTag}</label>
                                            <input id="uf-img-exp" type="date" class="wg-uf-input" value="${esc(state.imageExpiresAt)}">
                                        </div>
                                        ${goal === "business" ? `
                                            <div>
                                                <label for="uf-def-img" class="wg-uf-label" style="display:block;margin-bottom:4px;">Custom Default Image URL ${optTag}</label>
                                                <input id="uf-def-img" type="text" class="wg-uf-input" value="${esc(state.defaultImageUrl)}" placeholder="Saved fallback when scan photo expires">
                                            </div>
                                        ` : ""}
                                    </div>
                                    <div>
                                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                                            <span class="wg-uf-label">Photo Gallery (${state.galleryUrls.length} / 6)</span>
                                            <input type="file" id="uf-gal-files" accept="image/jpeg,image/png,image/webp" multiple style="display:none;">
                                            <button type="button" id="uf-gal-pick" class="wg-uf-btn wg-uf-btn-secondary">+ Add Gallery Photos</button>
                                        </div>
                                        <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                            ${state.galleryUrls.map((src, i) => `
                                                <div style="position:relative;width:82px;height:82px;border-radius:8px;overflow:hidden;border:1px solid #cbd5e1;">
                                                    <img src="${esc(safeImgSrc(src) || "/placeholder-500x500.jpg")}" alt="Gallery ${i + 1}" style="width:100%;height:100%;object-fit:cover;">
                                                    <button type="button" aria-label="Remove gallery photo ${i + 1}" class="uf-gal-del" data-idx="${i}" style="position:absolute;top:2px;right:2px;min-width:36px;min-height:36px;border-radius:999px;border:0;background:rgba(0,0,0,0.78);color:#fff;font-size:18px;font-weight:900;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">&times;</button>
                                                </div>
                                            `).join("")}
                                        </div>
                                    </div>
                                </div>
                            ` : ""}
                        </div>

                        <!-- SECTION 5: CONTACT & ADMIN CONTROLS -->
                        <div id="uf-sec-5" class="wg-uf-section">
                            <div class="wg-uf-sec-head">
                                <h3 class="wg-uf-sec-title"><span class="wg-uf-sec-num">5</span> ${isAdmin ? "Contact & Admin Controls" : "Contact Details"}</h3>
                                <span class="wg-uf-sec-badge">Optional</span>
                            </div>
                            <div class="wg-uf-grid2">
                                <div>
                                    <label for="uf-cname" class="wg-uf-label" style="display:block;margin-bottom:4px;">Contact Name ${optTag}</label>
                                    <input id="uf-cname" type="text" class="wg-uf-input" value="${esc(state.contactName)}" placeholder="Contact person">
                                </div>
                                <div>
                                    <label for="uf-email" class="wg-uf-label" style="display:block;margin-bottom:4px;">Contact / Reporting Email ${optTag}</label>
                                    <input id="uf-email" type="email" class="wg-uf-input" value="${esc(state.email)}" placeholder="owner@business.ca">
                                </div>
                            </div>
                            <div>
                                <label for="uf-phone" class="wg-uf-label" style="display:block;margin-bottom:4px;">Phone Number ${optTag}</label>
                                <input id="uf-phone" type="tel" maxlength="14" class="wg-uf-input" value="${esc(state.phone)}" placeholder="(905) 555-0123">
                            </div>

                            ${isAdmin ? `
                                <div class="wg-uf-admin-box">
                                    <div style="font-size:13px;font-weight:900;color:#1e1b4b;text-transform:uppercase;letter-spacing:0.04em;">Admin Controls (All Optional — Never Restricted)</div>
                                    <div class="wg-uf-grid2">
                                        <div>
                                            <label for="uf-status" class="wg-uf-label" style="display:block;margin-bottom:4px;">Approval Status</label>
                                            <select id="uf-status" class="wg-uf-input">
                                                <option value="approved"${state.status === "approved" ? " selected" : ""}>Approved &amp; Live</option>
                                                <option value="pending"${state.status === "pending" ? " selected" : ""}>Pending Review</option>
                                                ${goal !== "business" ? `<option value="pending_verification"${state.status === "pending_verification" ? " selected" : ""}>Waiting for Email Confirmation</option>` : ""}
                                                <option value="rejected"${state.status === "rejected" ? " selected" : ""}>Rejected</option>
                                            </select>
                                        </div>
                                        ${goal === "business" ? `
                                            <div>
                                                <label for="uf-ltype" class="wg-uf-label" style="display:block;margin-bottom:4px;">Listing Type</label>
                                                <select id="uf-ltype" class="wg-uf-input">
                                                    <option value="business"${state.listingType === "business" ? " selected" : ""}>Business</option>
                                                    <option value="venue"${state.listingType === "venue" ? " selected" : ""}>Venue / Hall / Park</option>
                                                </select>
                                            </div>
                                        ` : `
                                            <label style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;color:#1e3a8a;cursor:pointer;padding-top:22px;">
                                                <input type="checkbox" id="uf-spotlight" ${state.isSpotlight ? "checked" : ""} style="width:20px;height:20px;">
                                                <span>&#11088; Featured Weekend Spotlight</span>
                                            </label>
                                        `}
                                    </div>
                                    ${goal === "business" ? `
                                        <div class="wg-uf-grid2">
                                            <div>
                                                <label for="uf-slug" class="wg-uf-label" style="display:block;margin-bottom:4px;">URL Slug ${isEdit ? "(Locked)" : "(Auto)"}</label>
                                                <input id="uf-slug" type="text" class="wg-uf-input" value="${esc(state.slug)}" ${isEdit ? "readonly style='background:#f8fafc;'" : ""} placeholder="auto-generated-from-name">
                                            </div>
                                            <div>
                                                <label for="uf-source" class="wg-uf-label" style="display:block;margin-bottom:4px;">Source</label>
                                                <select id="uf-source" class="wg-uf-input">
                                                    <option value="curated"${state.source === "curated" ? " selected" : ""}>Curated</option>
                                                    <option value="submitted"${state.source === "submitted" ? " selected" : ""}>Submitted</option>
                                                    <option value="csv_import"${state.source === "csv_import" ? " selected" : ""}>CSV Import</option>
                                                    <option value="scraped"${state.source === "scraped" ? " selected" : ""}>Scraped</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div>
                                            <label for="uf-admin-notes" class="wg-uf-label" style="display:block;margin-bottom:4px;color:#854d0e;">&#128274; Private Admin Notes (Admins Only)</label>
                                            <textarea id="uf-admin-notes" rows="2" class="wg-uf-input" placeholder="Internal outreach, claim, or billing notes...">${esc(state.adminNotes)}</textarea>
                                        </div>
                                    ` : ""}
                                </div>
                            ` : ""}
                        </div>

                        <div id="wg-uf-status" class="wg-uf-status" role="status" aria-live="polite"></div>

                        <div class="wg-uf-actions">
                            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                <button type="button" id="uf-cancel" class="wg-uf-btn wg-uf-btn-secondary">Cancel</button>
                                ${isAdmin && isEdit ? `<button type="button" id="uf-delete" class="wg-uf-btn wg-uf-btn-danger">&#128465; Delete</button>` : ""}
                            </div>
                            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                ${isAdmin && isEdit ? `<button type="button" id="uf-save-approve" class="wg-uf-btn wg-uf-btn-success">&#9989; Save &amp; Approve Now</button>` : ""}
                                <button type="submit" id="uf-submit" class="wg-uf-btn wg-uf-btn-primary">
                                    ${role === "owner" ? "Submit for Admin Approval" : isEdit ? "&#128190; Save Changes" : "Save &amp; Publish"}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            `;

            bindEvents();
            updateGuidedUI();
            if (focusId) {
                const fEl = overlay.querySelector("#" + focusId);
                if (fEl && typeof fEl.focus === "function") fEl.focus();
            }
        }

        function syncFromInputs() {
            const val = (id) => { const el = overlay.querySelector("#" + id); return el ? el.value : ""; };
            state.businessName = val("uf-biz");
            state.title = val("uf-title");
            if (goal === "event") state.eventCategory = val("uf-cat") || "community_events";
            else if (goal === "sale") state.saleCategory = val("uf-cat");
            else if (goal === "business") state.businessCategory = val("uf-cat");
            state.priceText = val("uf-price");
            if (goal === "business") {
                state.hours = val("uf-hours");
                state.specialNotice = val("uf-notice");
                state.specialNoticeExpires = val("uf-notice-exp");
                const ap = overlay.querySelector("#uf-also-pub");
                if (ap) state.alsoPublish = ap.checked;
                if (overlay.querySelector("#uf-also-kind")) state.alsoPubKind = val("uf-also-kind");
                if (overlay.querySelector("#uf-also-title")) state.alsoPubTitle = val("uf-also-title");
            } else {
                state.dateType = val("uf-date-type") || "one_time";
                state.dateLabel = val("uf-date-label");
                state.startDate = val("uf-start");
                state.endDate = val("uf-end");
                if (overlay.querySelector("#uf-rec")) state.recurrenceRule = val("uf-rec");
            }
            state.location = val("uf-loc");
            state.community = val("uf-comm");
            state.link = val("uf-link");
            state.summary = val("uf-summary");
            state.serviceOptions = Array.from(overlay.querySelectorAll(".uf-svc:checked")).map((c) => c.value);
            if (state.menuOpen) {
                overlay.querySelectorAll(".uf-menu-name").forEach((inp) => {
                    const i = Number(inp.dataset.idx);
                    if (state.menuSections[i]) state.menuSections[i].name = inp.value;
                });
                overlay.querySelectorAll(".uf-menu-raw").forEach((ta) => {
                    const i = Number(ta.dataset.idx);
                    if (state.menuSections[i]) state.menuSections[i].raw_text = ta.value;
                });
            }
            if (state.photosOpen) {
                state.imageUrl = val("uf-img-url");
                state.imageExpiresAt = val("uf-img-exp");
                if (overlay.querySelector("#uf-def-img")) state.defaultImageUrl = val("uf-def-img");
            }
            state.contactName = val("uf-cname");
            state.email = val("uf-email");
            state.phone = val("uf-phone");
            if (isAdmin) {
                state.status = val("uf-status") || "approved";
                const sp = overlay.querySelector("#uf-spotlight");
                if (sp) state.isSpotlight = sp.checked;
                if (overlay.querySelector("#uf-ltype")) state.listingType = val("uf-ltype");
                if (overlay.querySelector("#uf-source")) state.source = val("uf-source");
                if (overlay.querySelector("#uf-slug")) state.slug = val("uf-slug");
                if (overlay.querySelector("#uf-admin-notes")) state.adminNotes = val("uf-admin-notes");
            }
        }

        async function runSnapRead(payloadMedia) {
            const stEl = overlay.querySelector("#uf-snap-status");
            const showSnap = (msg, ok = true) => {
                if (!stEl) return;
                stEl.style.display = "block";
                stEl.style.background = ok ? "#ecfdf5" : "#fef3c7";
                stEl.style.border = ok ? "1px solid #86efac" : "1px solid #f59e0b";
                stEl.style.color = ok ? "#065f46" : "#92400e";
                stEl.textContent = msg;
            };
            showSnap("Reading upload with AI — auto-filling the form below...", true);
            try {
                const targetKind = goal === "business" ? "business_info" : goal;
                let data, error;
                if (isAdmin) {
                    const sess = await client.auth.getSession();
                    const token = sess?.data?.session?.access_token || "";
                    ({ data, error } = await client.functions.invoke("admin-extract-media", {
                        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                        body: {
                            target_kind: targetKind,
                            business_name: state.businessName.trim(),
                            image_base64: payloadMedia.base64 || undefined,
                            storage_path: payloadMedia.storagePath || undefined,
                            mime_type: payloadMedia.mime || "image/webp"
                        }
                    }));
                } else {
                    ({ data, error } = await client.functions.invoke("public-extract-media", {
                        body: {
                            target_kind: targetKind,
                            image_base64: payloadMedia.base64,
                            mime_type: payloadMedia.mime || "image/webp"
                        }
                    }));
                }
                if (error || !data?.ok || !data?.extracted) {
                    let msg = data?.error || error?.message || "Could not read upload automatically.";
                    try { const j = await error?.context?.json?.(); if (j?.error) msg = j.error; } catch (_) {}
                    showSnap(msg, false);
                    return;
                }
                const ex = data.extracted;
                syncFromInputs();
                if (ex.title) { state.title = ex.title; state.aiKeys.add("title"); }
                if (ex.business_name && role !== "owner") { state.businessName = ex.business_name; state.aiKeys.add("businessName"); }
                if (ex.location || ex.address) { state.location = ex.location || ex.address; state.aiKeys.add("location"); }
                if (ex.community) {
                    const mc = COMMUNITIES.find((c) => c.toLowerCase() === String(ex.community).toLowerCase() || String(ex.community).toLowerCase().includes(c.toLowerCase()));
                    if (mc) { state.community = mc; state.aiKeys.add("community"); }
                }
                if (ex.category && goal === "business") {
                    const mcat = BIZ_CATEGORIES.find((c) => c.toLowerCase() === String(ex.category).toLowerCase());
                    if (mcat) state.businessCategory = mcat;
                }
                if (ex.price_text) { state.priceText = ex.price_text; state.aiKeys.add("priceText"); }
                if (ex.hours) { state.hours = ex.hours; state.aiKeys.add("hours"); }
                if (ex.special_notice) { state.specialNotice = ex.special_notice; state.aiKeys.add("specialNotice"); }
                if (ex.special_notice_expires_at) state.specialNoticeExpires = ex.special_notice_expires_at;
                if (ex.website) { state.link = ex.website; state.aiKeys.add("link"); }
                if (ex.phone && !state.phone) state.phone = formatPhone(ex.phone);
                if (ex.date_label) state.dateLabel = ex.date_label;
                if (ex.start_date) state.startDate = String(ex.start_date).slice(0, 10);
                if (ex.end_date) state.endDate = String(ex.end_date).slice(0, 10);
                const sumText = [ex.summary || ex.description || "", ex.additional_info || ""].filter(Boolean).join("\n\n");
                if (sumText) { state.summary = sumText; state.aiKeys.add("summary"); }
                if (Array.isArray(ex.sections) && ex.sections.length) {
                    const mapped = ex.sections.map((s) => ({
                        name: String(s.name || s.title || "Menu").trim(),
                        raw_text: s.raw_text || (Array.isArray(s.items) ? s.items.map((it) => [it.name, it.price ? `— ${it.price}` : "", it.description ? `(${it.description})` : ""].filter(Boolean).join(" ")).join("\n") : ""),
                        items: Array.isArray(s.items) ? s.items : []
                    })).filter((s) => s.name || s.raw_text || s.items.length);
                    if (mapped.length) {
                        state.menuSections = state.menuSections.concat(mapped);
                        state.menuOpen = true;
                    }
                }
                if (payloadMedia.dataUrl) {
                    state.imageUrl = payloadMedia.dataUrl;
                    state.photosOpen = true;
                }
                render();
                const stAfter = overlay.querySelector("#uf-snap-status");
                if (stAfter) {
                    stAfter.style.display = "block";
                    stAfter.style.background = "#ecfdf5";
                    stAfter.style.border = "1px solid #86efac";
                    stAfter.style.color = "#065f46";
                    stAfter.textContent = "Auto-filled! Review the fields below and tap Save whenever you are ready.";
                }
            } catch (err) {
                showSnap("AI read failed: " + (err?.message || err), false);
            }
        }

        async function saveAll(forceApprove = false) {
            syncFromInputs();
            const submitBtn = overlay.querySelector("#uf-submit");
            const appBtn = overlay.querySelector("#uf-save-approve");
            if (submitBtn) submitBtn.disabled = true;
            if (appBtn) appBtn.disabled = true;
            setStatus("Saving...", true);

            try {
                const cleanSections = state.menuSections
                    .map((s) => ({
                        name: String(s.name || "").trim(),
                        raw_text: String(s.raw_text || "").trim(),
                        items: Array.isArray(s.items) ? s.items : []
                    }))
                    .filter((s) => s.name || s.raw_text || s.items.length > 0);
                const menuObj = {};
                if (state.serviceOptions.length) menuObj.service_options = state.serviceOptions;
                if (cleanSections.length) menuObj.sections = cleanSections;

                const cleanLink = state.link.trim() ? safeHttpUrl(state.link) : "";
                if (state.link.trim() && !cleanLink) {
                    throw new Error("Please enter a valid http:// or https:// website link (or leave blank).");
                }
                const cleanImgUrl = state.imageUrl.trim() ? safeImgSrc(state.imageUrl) : "";
                if (state.imageUrl.trim() && !cleanImgUrl) {
                    throw new Error("Main photo URL must be an https:// image link or uploaded photo.");
                }
                const cleanDefImgUrl = state.defaultImageUrl.trim() ? safeImgSrc(state.defaultImageUrl) : "";
                const safeGallery = state.galleryUrls.map(safeImgSrc).filter(Boolean).slice(0, 6);

                // 1. Business Owner Portal Edit (Admin approval required via RPC)
                if (role === "owner") {
                    const changes = {
                        location: state.location.trim(),
                        community: state.community.trim(),
                        phone: state.phone.trim(),
                        link: cleanLink,
                        contact_email: state.email.trim().toLowerCase(),
                        notes: state.summary.trim(),
                        hours: state.hours.trim(),
                        special_notice: state.specialNotice.trim(),
                        special_notice_expires_at: state.specialNotice.trim() ? (state.specialNoticeExpires || null) : null,
                        image_url: cleanImgUrl,
                        image_expires_at: state.imageExpiresAt || null,
                        default_image_url: cleanDefImgUrl,
                        gallery_urls: safeGallery,
                        menu_items: menuObj
                    };
                    const { data, error } = await client.rpc("wg_submit_business_edit", {
                        changes_input: changes,
                        business_id_input: rec?.id || null
                    });
                    if (error || !data || !data.ok) throw new Error((data && data.error) || (error && error.message) || "Could not submit update.");
                    closeModal();
                    if (opts.onSaved) opts.onSaved(changes, { ownerPending: true });
                    return;
                }

                // 2. Admin Business Create / Edit (ZERO required restrictions!)
                if (goal === "business") {
                    const isBlankName = !state.businessName.trim();
                    const safeName = state.businessName.trim() || "Untitled Business";
                    const payload = {
                        name: safeName,
                        location: state.location.trim(),
                        community: state.community.trim() || DEFAULT_TOWN,
                        category: state.businessCategory.trim() || "Local Business",
                        phone: state.phone.trim() || null,
                        link: cleanLink || null,
                        contact_email: state.email.trim().toLowerCase() || null,
                        notes: state.summary.trim() || null,
                        hours: state.hours.trim() || null,
                        special_notice: state.specialNotice.trim() || null,
                        special_notice_expires_at: state.specialNotice.trim() ? (state.specialNoticeExpires || null) : null,
                        image_url: cleanImgUrl || null,
                        image_expires_at: state.imageExpiresAt || null,
                        default_image_url: cleanDefImgUrl || null,
                        gallery_urls: safeGallery,
                        menu_items: Object.keys(menuObj).length ? menuObj : null,
                        listing_type: state.listingType || "business",
                        source: state.source || "curated",
                        status: forceApprove ? "approved" : (state.status || "approved")
                    };
                    if (!isEdit) {
                        const baseSlug = state.slug.trim() || slugify(safeName);
                        payload.slug = isBlankName ? `${baseSlug}-${Date.now().toString(36).slice(-5)}` : baseSlug;
                    }
                    if (isEdit && rec?.image_url && cleanImgUrl && rec.image_url !== cleanImgUrl && !payload.default_image_url) {
                        payload.default_image_url = rec.image_url;
                    }

                    let res;
                    if (isEdit && rec?.id) {
                        res = await client.from("directory_listings").update(payload).eq("id", rec.id).select("*").single();
                        if (res.error && /(hours|special_notice|default_image_url|image_expires_at)/.test(res.error.message || "")) {
                            const { hours: _h, special_notice: _sn, special_notice_expires_at: _sne, default_image_url: _di, image_expires_at: _ie, ...safeP } = payload;
                            res = await client.from("directory_listings").update(safeP).eq("id", rec.id).select("*").single();
                        }
                    } else {
                        res = await client.from("directory_listings").insert([payload]).select("*").single();
                        if (res.error && /23505|duplicate key.*slug/i.test(res.error.message || res.error.code || "")) {
                            payload.slug = `${payload.slug}-${Math.random().toString(36).slice(2, 6)}`;
                            res = await client.from("directory_listings").insert([payload]).select("*").single();
                        }
                        if (res.error && /(hours|special_notice|default_image_url|image_expires_at)/.test(res.error.message || "")) {
                            const { hours: _h, special_notice: _sn, special_notice_expires_at: _sne, default_image_url: _di, image_expires_at: _ie, ...safeP } = payload;
                            res = await client.from("directory_listings").insert([safeP]).select("*").single();
                        }
                    }
                    if (res.error) throw res.error;
                    const savedBiz = res.data;

                    // Save private admin notes (correct table: directory_listing_admin_notes, key: business_id)
                    if (savedBiz?.id) {
                        try {
                            await client.from("directory_listing_admin_notes").upsert([{
                                business_id: savedBiz.id,
                                notes: state.adminNotes.trim(),
                                updated_at: new Date().toISOString()
                            }], { onConflict: "business_id" });
                        } catch (_) {}
                    }

                    // Optional simultaneous dated notice listing
                    if (state.alsoPublish && savedBiz?.id) {
                        const pubTitle = state.alsoPubTitle.trim() || `${safeName} — Special Hours & Notice`;
                        const evRec = {
                            title: pubTitle,
                            business_name: safeName,
                            directory_listing_id: savedBiz.id,
                            community: payload.community,
                            location: payload.location || DEFAULT_LOCATION,
                            event_date_label: state.specialNoticeExpires ? `Until ${fmtIsoLabel(state.specialNoticeExpires)}` : "Upcoming",
                            date_type: "one_time",
                            event_start_date: new Date().toISOString().slice(0, 10),
                            expires_after: state.specialNoticeExpires || null,
                            summary: [state.specialNotice.trim(), state.summary.trim()].filter(Boolean).join("\n\n") || pubTitle,
                            category: state.alsoPubKind === "dining" ? "dining" : state.alsoPubKind === "sale" ? "special_sale" : "community_events",
                            submitter_email: adminEmail,
                            status: "approved",
                            image_url: payload.image_url || null,
                            image_expires_at: payload.image_expires_at || null
                        };
                        await client.from("vendor_events").insert([evRec]);
                    }

                    if (state.activeInboxId) {
                        try { await client.from("extraction_inbox").update({ status: "published" }).eq("id", state.activeInboxId); } catch (_) {}
                    }
                    closeModal();
                    if (opts.onSaved) opts.onSaved(savedBiz, { goal: "business", approvedNow: Boolean(forceApprove || (payload.status === "approved" && rec?.status !== "approved")) });
                    return;
                }

                // 3. Admin Listing (Event / Dining / Sale) Create / Edit (ZERO required restrictions!)
                const isBlankTitle = !state.title.trim();
                const safeTitle = state.title.trim() || "Untitled Listing";
                const safeBiz = state.businessName.trim();
                const autoLabel = state.dateLabel.trim()
                    || (state.startDate && state.endDate && state.endDate !== state.startDate
                        ? `${fmtIsoLabel(state.startDate)} to ${fmtIsoLabel(state.endDate)}`
                        : state.startDate ? fmtIsoLabel(state.startDate) : "TBA");
                const finalImg = cleanImgUrl ? (state.imagePending && !forceApprove ? `pending:${cleanImgUrl}` : cleanImgUrl) : null;
                const nextStatus = forceApprove ? "approved" : (state.status || "approved");
                const payload = {
                    title: safeTitle,
                    business_name: safeBiz,
                    category: goal === "dining" ? "dining" : goal === "sale" ? "special_sale" : (state.eventCategory || "community_events"),
                    sale_category: goal === "sale" ? (state.saleCategory || null) : null,
                    price_text: state.priceText.trim() || null,
                    date_type: state.dateType || "one_time",
                    event_date_label: autoLabel,
                    event_start_date: state.startDate || null,
                    expires_after: state.endDate || null,
                    recurrence_rule: state.recurrenceRule.trim() || null,
                    location: state.location.trim() || DEFAULT_LOCATION,
                    community: state.community.trim() || DEFAULT_COMMUNITY,
                    link: cleanLink || MAIN_URL,
                    summary: state.summary.trim(),
                    service_options: state.serviceOptions,
                    image_url: finalImg,
                    image_expires_at: state.imageExpiresAt || null,
                    gallery_urls: safeGallery,
                    contact_name: state.contactName.trim() || null,
                    submitter_email: state.email.trim().toLowerCase() || adminEmail,
                    contact_phone: state.phone.trim() || null,
                    is_spotlight: Boolean(state.isSpotlight),
                    status: nextStatus
                };
                if (state.matchedBizId) payload.directory_listing_id = state.matchedBizId;
                if (!isEdit) {
                    const baseSlug = slugify(`${safeTitle}-${safeBiz || DEFAULT_COMMUNITY}`);
                    payload.slug = isBlankTitle ? `${baseSlug}-${Date.now().toString(36).slice(-5)}` : baseSlug;
                }

                let res;
                if (isEdit && rec?.id) {
                    res = await client.from("vendor_events").update(payload).eq("id", rec.id).select("*").single();
                    if (res.error && /(gallery_urls|image_expires_at|directory_listing_id)/.test(res.error.message || "")) {
                        const { gallery_urls: _g, image_expires_at: _ie, directory_listing_id: _d, ...safeP } = payload;
                        res = await client.from("vendor_events").update(safeP).eq("id", rec.id).select("*").single();
                    }
                } else {
                    res = await client.from("vendor_events").insert([payload]).select("*").single();
                    if (res.error && /23505|duplicate key.*slug/i.test(res.error.message || res.error.code || "")) {
                        payload.slug = `${payload.slug}-${Math.random().toString(36).slice(2, 6)}`;
                        res = await client.from("vendor_events").insert([payload]).select("*").single();
                    }
                    if (res.error && /(gallery_urls|image_expires_at|directory_listing_id)/.test(res.error.message || "")) {
                        const { gallery_urls: _g, image_expires_at: _ie, directory_listing_id: _d, ...safeP } = payload;
                        res = await client.from("vendor_events").insert([safeP]).select("*").single();
                    }
                }
                if (res.error) throw res.error;
                if (state.activeInboxId) {
                    try { await client.from("extraction_inbox").update({ status: "published" }).eq("id", state.activeInboxId); } catch (_) {}
                }
                closeModal();
                const approvedNow = Boolean(forceApprove || (nextStatus === "approved" && rec?.status !== "approved"));
                if (opts.onSaved) opts.onSaved(res.data, { goal, approvedNow, cleanImg: finalImg });
            } catch (err) {
                setStatus("Could not save: " + (err?.message || err), false);
                if (submitBtn) submitBtn.disabled = false;
                if (appBtn) appBtn.disabled = false;
            }
        }

        function bindEvents() {
            overlay.querySelector("#uf-close").onclick = closeModal;
            overlay.querySelector("#uf-cancel").onclick = closeModal;

            overlay.querySelectorAll(".wg-uf-chip").forEach((chip) => {
                chip.onclick = () => {
                    const target = overlay.querySelector("#" + chip.dataset.jump);
                    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
                };
            });

            overlay.querySelectorAll(".wg-uf-goal-btn").forEach((btn) => {
                btn.onclick = () => {
                    syncFromInputs();
                    goal = btn.dataset.goal;
                    render(btn.id);
                };
            });

            overlay.querySelector("#uf-snap-btn").onclick = () => overlay.querySelector("#uf-snap-file").click();
            overlay.querySelector("#uf-snap-file").onchange = async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const media = await compressImageFile(file);
                await runSnapRead(media);
            };

            const inboxBtn = overlay.querySelector("#uf-inbox-btn");
            if (inboxBtn) {
                inboxBtn.onclick = async () => {
                    const box = overlay.querySelector("#uf-inbox-box");
                    box.style.display = "grid";
                    box.innerHTML = `<div style="font-size:14px;color:#475569;">Loading emailed flyers &amp; menus from ${esc(INBOX_EMAIL)}...</div>`;
                    const { data, error } = await client.from("extraction_inbox").select("*").eq("status", "pending_preview").order("created_at", { ascending: false }).limit(15);
                    if (error) { box.innerHTML = `<div style="font-size:14px;color:#991b1b;">Inbox error: ${esc(error.message)}</div>`; return; }
                    if (!data || !data.length) { box.innerHTML = `<div style="font-size:14px;color:#475569;">No pending emailed flyers or menus right now.</div>`; return; }
                    box.innerHTML = data.map((row) => `
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px;border:1px solid #e2e8f0;border-radius:8px;">
                            <div style="min-width:0;flex:1;">
                                <div style="font-size:14px;font-weight:800;color:#0f172a;">${esc(row.subject || "Emailed Flyer / Menu")}</div>
                                <div style="font-size:12px;color:#64748b;">From: ${esc(row.sender_email || "upload")}</div>
                            </div>
                            <button type="button" class="wg-uf-btn wg-uf-btn-success uf-inbox-read" data-id="${esc(row.id)}" style="padding:6px 12px;font-size:13px;">Read &amp; Auto-Fill</button>
                        </div>
                    `).join("");
                    box.querySelectorAll(".uf-inbox-read").forEach((b) => {
                        b.onclick = async () => {
                            const item = data.find((r) => r.id === b.dataset.id);
                            if (!item) return;
                            state.activeInboxId = item.id;
                            let preview = "";
                            if (item.mime_type !== "application/pdf" && item.storage_path) {
                                const { data: sg } = await client.storage.from("extraction-inbox").createSignedUrl(item.storage_path, 600);
                                preview = sg?.signedUrl || "";
                            }
                            await runSnapRead({ storagePath: item.storage_path, mime: item.mime_type || "image/jpeg", dataUrl: preview });
                        };
                    });
                };
            }

            const bizInp = overlay.querySelector("#uf-biz");
            if (bizInp && role !== "owner") {
                bizInp.addEventListener("input", () => {
                    const q = bizInp.value.trim();
                    const low = q.toLowerCase();
                    const qKey = normalizeBizKey(q);
                    const match = low ? businesses.find((b) => String(b.name || "").trim().toLowerCase() === low || (qKey.length >= 4 && normalizeBizKey(b.name) === qKey)) : null;
                    const hint = overlay.querySelector("#uf-biz-hint");
                    state.matchedBizId = match ? match.id : null;
                    if (match) {
                        hint.style.color = "#065f46";
                        hint.textContent = `✓ Matched directory business: ${match.name}`;
                        const locEl = overlay.querySelector("#uf-loc");
                        const commEl = overlay.querySelector("#uf-comm");
                        const linkEl = overlay.querySelector("#uf-link");
                        const phEl = overlay.querySelector("#uf-phone");
                        if (locEl && !locEl.value.trim() && match.location) locEl.value = match.location;
                        if (commEl && !commEl.value && match.community) commEl.value = match.community;
                        if (linkEl && !linkEl.value.trim() && match.link && !new RegExp(SITE_DOMAIN, "i").test(match.link)) linkEl.value = match.link;
                        if (phEl && !phEl.value.trim() && match.phone) phEl.value = formatPhone(match.phone);
                    } else {
                        hint.textContent = "";
                    }
                    syncFromInputs();
                    updateGuidedUI();
                });
            }

            const dtSel = overlay.querySelector("#uf-date-type");
            if (dtSel) dtSel.onchange = () => { syncFromInputs(); render("uf-date-type"); };
            const apCb = overlay.querySelector("#uf-also-pub");
            if (apCb) apCb.onchange = () => { syncFromInputs(); render("uf-also-pub"); };

            const phoneEl = overlay.querySelector("#uf-phone");
            if (phoneEl) phoneEl.addEventListener("input", () => { phoneEl.value = formatPhone(phoneEl.value); });

            const testLinkBtn = overlay.querySelector("#uf-test-link");
            if (testLinkBtn) {
                testLinkBtn.onclick = () => {
                    const href = safeHttpUrl(overlay.querySelector("#uf-link")?.value || "");
                    if (!href) {
                        setStatus("Enter a valid https:// or http:// website URL before testing.", false);
                        return;
                    }
                    window.open(href, "_blank", "noopener,noreferrer");
                };
            }

            overlay.querySelector("#uf-toggle-menu").onclick = () => { syncFromInputs(); state.menuOpen = !state.menuOpen; render("uf-toggle-menu"); };
            const addMenuBtn = overlay.querySelector("#uf-add-menu-sec");
            if (addMenuBtn) addMenuBtn.onclick = () => { syncFromInputs(); state.menuSections.push({ name: "", raw_text: "", items: [] }); state.menuOpen = true; render("uf-add-menu-sec"); };
            overlay.querySelectorAll(".uf-menu-del").forEach((b) => {
                b.onclick = () => { syncFromInputs(); state.menuSections.splice(Number(b.dataset.idx), 1); render("uf-toggle-menu"); };
            });

            overlay.querySelector("#uf-toggle-photos").onclick = () => { syncFromInputs(); state.photosOpen = !state.photosOpen; render("uf-toggle-photos"); };
            const imgPick = overlay.querySelector("#uf-img-pick");
            if (imgPick) {
                imgPick.onclick = () => overlay.querySelector("#uf-img-file").click();
                overlay.querySelector("#uf-img-file").onchange = async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    const m = await compressImageFile(file, 150 * 1024, 900);
                    syncFromInputs();
                    state.imageUrl = m.dataUrl;
                    state.imagePending = false;
                    render("uf-img-pick");
                };
                overlay.querySelector("#uf-img-clear").onclick = () => { syncFromInputs(); state.imageUrl = ""; state.imagePending = false; render("uf-img-clear"); };
                const appImg = overlay.querySelector("#uf-img-approve");
                if (appImg) appImg.onclick = () => { syncFromInputs(); state.imagePending = false; render("uf-toggle-photos"); };
                overlay.querySelector("#uf-img-url").oninput = (e) => {
                    const prev = overlay.querySelector("#uf-img-prev");
                    if (prev) prev.src = safeImgSrc(e.target.value) || "/placeholder-500x500.jpg";
                };
                overlay.querySelector("#uf-gal-pick").onclick = () => overlay.querySelector("#uf-gal-files").click();
                overlay.querySelector("#uf-gal-files").onchange = async (e) => {
                    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 6 - state.galleryUrls.length));
                    e.target.value = "";
                    syncFromInputs();
                    for (const file of files) {
                        const m = await compressImageFile(file, 140 * 1024, 700);
                        if (m.dataUrl && state.galleryUrls.length < 6) state.galleryUrls.push(m.dataUrl);
                    }
                    render("uf-gal-pick");
                };
                overlay.querySelectorAll(".uf-gal-del").forEach((b) => {
                    b.onclick = () => { syncFromInputs(); state.galleryUrls.splice(Number(b.dataset.idx), 1); render("uf-gal-pick"); };
                });
            }

            overlay.querySelector("#wg-uf-form").onsubmit = (e) => { e.preventDefault(); saveAll(false); };
            const saveAppBtn = overlay.querySelector("#uf-save-approve");
            if (saveAppBtn) saveAppBtn.onclick = () => saveAll(true);

            const delBtn = overlay.querySelector("#uf-delete");
            if (delBtn && isEdit && rec?.id) {
                delBtn.onclick = async () => {
                    if (!confirm(`Delete "${state.title || state.businessName || "this item"}" permanently?`)) return;
                    const table = goal === "business" ? "directory_listings" : "vendor_events";
                    const { error } = await client.from(table).delete().eq("id", rec.id);
                    if (error) { setStatus("Delete failed: " + error.message, false); return; }
                    closeModal();
                    if (opts.onDeleted) opts.onDeleted(rec.id, { goal });
                };
            }

            overlay.querySelector("#wg-uf-form").addEventListener("input", (ev) => {
                const fieldWrap = ev.target && ev.target.closest ? ev.target.closest(".wg-uf-field[data-key]") : null;
                if (fieldWrap && fieldWrap.dataset.key) state.aiKeys.delete(fieldWrap.dataset.key);
                syncFromInputs();
                updateGuidedUI();
            });
        }

        document.body.appendChild(overlay);
        render();
    }

    window.WGUnifiedForm = { open, enhanceForm };
})();
