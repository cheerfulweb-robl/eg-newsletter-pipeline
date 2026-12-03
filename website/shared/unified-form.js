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
     * Opens the single amalgamated React Unified Form (/submission?embed=1) inside a modal.
     */
    async function open(opts = {}) {
        injectStyles();
        const role = opts.role === "owner" ? "owner" : "admin";
        const isEdit = opts.mode === "edit" && Boolean(opts.record);
        const goal = ["event", "dining", "sale", "business"].includes(opts.goal) ? opts.goal : "event";
        const rec = opts.record || null;
        const adminEmail = opts.adminEmail || ADMIN_FALLBACK_EMAIL;

        const existing = document.getElementById("wg-uf-overlay");
        if (existing) existing.remove();

        try {
            sessionStorage.setItem("wg_embed_form_init", JSON.stringify({
                goal,
                mode: isEdit ? "edit" : "create",
                role,
                record: rec,
                adminEmail
            }));
        } catch (_) {}

        const overlay = document.createElement("div");
        overlay.id = "wg-uf-overlay";
        overlay.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:12px;";
        overlay.innerHTML = `
            <div role="dialog" aria-modal="true" aria-label="Unified Listing Form" style="position:relative;width:100%;max-width:980px;height:min(92vh,900px);background:#ffffff;border-radius:20px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.45);overflow:hidden;display:flex;flex-direction:column;">
                <button type="button" id="wg-uf-close" aria-label="Close form" style="position:absolute;top:10px;right:12px;z-index:10;min-width:44px;min-height:44px;border-radius:9999px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-size:22px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.12);">&times;</button>
                <iframe id="wg-uf-iframe" title="Unified Listing Form" src="/submission?tab=${encodeURIComponent(goal)}&embed=1" style="width:100%;height:100%;border:0;flex:1;background:#ffffff;"></iframe>
            </div>
        `;

        function closeModal() {
            window.removeEventListener("message", onMessage);
            document.removeEventListener("keydown", onKeyDown);
            try { sessionStorage.removeItem("wg_embed_form_init"); } catch (_) {}
            overlay.remove();
        }

        function onKeyDown(ev) {
            if (ev.key === "Escape") closeModal();
        }

        function onMessage(ev) {
            if (ev.origin !== window.location.origin) return;
            const d = ev.data || {};
            if (d.type === "wg_unified_saved") {
                closeModal();
                if (opts.onSaved) opts.onSaved(d.row, d.meta);
            } else if (d.type === "wg_unified_deleted") {
                closeModal();
                if (opts.onDeleted) opts.onDeleted(rec && rec.id, { goal });
            } else if (d.type === "wg_unified_cancel") {
                closeModal();
            }
        }

        window.addEventListener("message", onMessage);
        document.addEventListener("keydown", onKeyDown);
        overlay.querySelector("#wg-uf-close").onclick = closeModal;
        overlay.addEventListener("click", (ev) => { if (ev.target === overlay) closeModal(); });
        document.body.appendChild(overlay);
    }

    window.WGUnifiedForm = { open, enhanceForm };
})();
