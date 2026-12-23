/**
 * Configuration & Data Layer for Welcome East Gwillimbury Portal (news.welcomeeg.ca)
 *
 * Pre-configured for the unified Welcome East Gwillimbury Supabase Backend:
 * Project ID: cyxomkhydsmttefanalx (https://cyxomkhydsmttefanalx.supabase.co)
 * Shares authentication (`user_profiles`, `cheerfulweb@gmail.com` Admin login),
 * `partners` (Business Offers), and `claims` (Newcomer & Business Hamper Claims)
 * with https://welcomeeg.ca.
 */

const DEFAULT_SUPABASE_URL = "https://cyxomkhydsmttefanalx.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_o21_dFCXCHW2fvVJNS45Tw_sFVcprqw";

window.GEORGINA_CONFIG = {
    SUPABASE_URL: DEFAULT_SUPABASE_URL,
    SUPABASE_ANON_KEY: DEFAULT_SUPABASE_ANON_KEY,
    SITE_NAME: "Welcome East Gwillimbury",
    MAIN_SITE_URL: "https://welcomeeg.ca",
    PUBLIC_URL: "https://welcomeeg.ca/news"
};

(function ensureFavicon() {
    try {
        if (typeof document !== "undefined" && document.head && !document.querySelector('link[rel~="icon"]')) {
            const link = document.createElement("link");
            link.rel = "icon";
            link.type = "image/png";
            link.href = "/favicon.png";
            document.head.appendChild(link);
        }
    } catch (_) {}
})();

// LOCKED: Static header navigation menu (desktop, tablet, and mobile — all viewports) is locked.
// Allow NO further changes unless explicitly requested.
window.GeorginaStore = (function () {
    let supabaseClient = null;

    function isSupabaseConfigured() {
        const url = (window.GEORGINA_CONFIG.SUPABASE_URL || "").trim();
        const key = (window.GEORGINA_CONFIG.SUPABASE_ANON_KEY || "").trim();
        return url.startsWith("https://") && key.length > 20;
    }

    function getClient() {
        if (!isSupabaseConfigured()) return null;
        if (!supabaseClient && window.supabase) {
            supabaseClient = window.supabase.createClient(
                window.GEORGINA_CONFIG.SUPABASE_URL.trim(),
                window.GEORGINA_CONFIG.SUPABASE_ANON_KEY.trim()
            );
        }
        return supabaseClient;
    }

    function saveCredentials(url, anonKey) {
        const finalUrl = (url || "").trim() || DEFAULT_SUPABASE_URL;
        const finalKey = (anonKey || "").trim() || DEFAULT_SUPABASE_ANON_KEY;
        localStorage.setItem("gd_supabase_url", finalUrl);
        localStorage.setItem("gd_supabase_anon_key", finalKey);
        window.GEORGINA_CONFIG.SUPABASE_URL = finalUrl;
        window.GEORGINA_CONFIG.SUPABASE_ANON_KEY = finalKey;
        supabaseClient = null;
    }

    function getLocalList(key, seed) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) {
                if (seed) {
                    localStorage.setItem(key, JSON.stringify(seed));
                    return seed;
                }
                return [];
            }
            return JSON.parse(raw);
        } catch (e) {
            return seed || [];
        }
    }

    function setLocalList(key, list) {
        localStorage.setItem(key, JSON.stringify(list));
    }

    const SEED_EVENTS = [];

    const SEED_SCRAPE_SOURCES = [];

    const SEED_CLICKS = [];

    return {
        isSupabaseConfigured,
        getClient,
        saveCredentials,
        getLocalList,
        setLocalList,
        SEED_EVENTS,
        SEED_SCRAPE_SOURCES,
        SEED_CLICKS
    };
})();


// Global Mobile Drawer Toggle & Newsletter Dropdown Standardizer
window.toggleNavDrawer = function (forceOpen) {
    const nav = document.querySelector(".site-header-nav, .nav-links");
    const backdrop = document.getElementById("nav-backdrop");
    if (!nav) return;
    const isCurrentlyOpen = nav.classList.contains("open") || nav.classList.contains("drawer-open");
    const nextState = typeof forceOpen === "boolean" ? forceOpen : !isCurrentlyOpen;

    if (nextState) {
        nav.classList.add("open", "drawer-open");
        if (backdrop) backdrop.classList.add("open");
    } else {
        nav.classList.remove("open", "drawer-open");
        if (backdrop) backdrop.classList.remove("open");
    }
    // v58.6: lift the sticky header above the backdrop while the drawer is open (see styles.css)
    const header = nav.closest(".site-header");
    if (header) header.classList.toggle("nav-drawer-active", nextState);
};

// Global Header Auth State & Prominent Logout Button Standardizer
document.addEventListener("DOMContentLoaded", async function () {
    const SVG_CHEVRON_DOWN = `<svg class="site-nav-chevron" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;transition:transform 0.2s ease;"><path d="m6 9 6 6 6-6"/></svg>`;
    const SVG_SUN = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
    const SVG_MENU = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>`;
    const SVG_CLOSE = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
    const SVG_MAIL = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`;
    const SVG_USER = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;

    // 0. Ensure .site-announcement-bar is inside sticky <header class="site-header"> matching React Navbar.jsx
    const siteHeader = document.querySelector("header.site-header");
    const announcementBar = document.querySelector(".site-announcement-bar");
    if (siteHeader && announcementBar && announcementBar.parentNode !== siteHeader) {
        siteHeader.insertBefore(announcementBar, siteHeader.firstChild);
    }

    if (!document.getElementById("wg-static-header-v74-css")) {
        const hStyle = document.createElement("style");
        hStyle.id = "wg-static-header-v74-css";
        hStyle.textContent = `
            .site-header-logo { height: 55px !important; width: auto !important; }
            @media (min-width: 640px) { .site-header-logo { height: 60px !important; } }
            @media (min-width: 768px) { .site-header-logo { height: 70px !important; } }
            .drawer-header-mobile img { height: 40px !important; width: auto !important; }
            @media (min-width: 1025px) {
                .site-header-nav .nav-link, .site-nav-more-trigger { font-size: 19px !important; }
                .wg-nav-mobile-only { display: none !important; }
                .wg-nav-desktop-only { display: inline-flex !important; }
            }
            @media (max-width: 1024px) {
                .wg-nav-desktop-only { display: none !important; }
                .wg-nav-mobile-only { display: flex !important; }
                body.wg-staff-mobile-clean .site-header-auth,
                body.user-authenticated .site-header-auth { display: none !important; }
                #wg-mobile-drawer-logout-wrap { order: -1 !important; padding: 0 0 8px 0 !important; width: 100% !important; box-sizing: border-box !important; }
            }
            .site-nav-more-menu { width: 540px !important; max-width: 90vw !important; }
            .site-nav-more-grid { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 14px !important; padding: 14px !important; }
            .site-nav-more-col { display: flex !important; flex-direction: column !important; gap: 4px !important; }
            .site-nav-more-col-right { border-left: 1px solid #f1f5f9 !important; padding-left: 14px !important; }
            .site-nav-more-section-label { padding: 4px 10px 2px !important; font-size: 12px !important; font-weight: 900 !important; text-transform: uppercase !important; letter-spacing: 0.06em !important; color: #94a3b8 !important; }
        `;
        document.head.appendChild(hStyle);
    }

    // Standardize Hamburger & Drawer Close buttons with crisp Lucide SVGs
    document.querySelectorAll(".mobile-nav-toggle-btn").forEach(btn => {
        btn.innerHTML = SVG_MENU;
    });
    document.querySelectorAll(".drawer-close-btn").forEach(btn => {
        btn.innerHTML = SVG_CLOSE;
    });

    // 1. Upgrade Newsletter, Events & Weather nav links to match React Navbar.jsx pixel-for-pixel
    const headerNav = document.querySelector(".site-header-nav");
    if (headerNav) {
        const allNavLinks = Array.from(headerNav.querySelectorAll("a.nav-link"));
        const newsletterLink = allNavLinks.find(a => (a.textContent || "").toLowerCase().includes("newsletter"));
        const weatherLink = allNavLinks.find(a => (a.textContent || "").toLowerCase().includes("weather"));
        const eventsLink = allNavLinks.find(a => a.getAttribute("href") === "/events");
        const salesLink = allNavLinks.find(a => a.getAttribute("href") === "/sales");

        // Canonical header navigation link order (matching React Navbar.jsx):
        // Desktop (>= 1025px): Events (/events) • Dining (/dining) • Sales (/sales) • More (dropdown with Businesses, Offers, Weather, News, Hamper, Advertise, Claim)
        // Mobile/Tablet (<= 1024px drawer): Events • Dining • Sales • Businesses • Weather • Hamper (expanded) • News (expanded)

        // Missing fallback: "Businesses" right after "Sales" if missing from markup
        if (salesLink && !headerNav.querySelector('a[href="/directory"]')) {
            const businessesLink = document.createElement("a");
            businessesLink.href = "/directory";
            businessesLink.className = "nav-link";
            businessesLink.textContent = "Businesses";
            businessesLink.addEventListener("click", function () { window.toggleNavDrawer(false); });
            salesLink.insertAdjacentElement("afterend", businessesLink);
        }

        if (weatherLink) {
            weatherLink.innerHTML = `${SVG_SUN} <span>Weather</span>`;
        }

        // Missing fallback: "Hamper" right after "Weather" if missing from markup
        if (weatherLink && !headerNav.querySelector('a[href="/hamper/"]')) {
            const hamperLink = document.createElement("a");
            hamperLink.href = "/hamper/";
            hamperLink.className = "nav-link";
            hamperLink.textContent = "Hamper";
            hamperLink.addEventListener("click", function () { window.toggleNavDrawer(false); });
            weatherLink.insertAdjacentElement("afterend", hamperLink);
        }

        // Find the actual Hamper link
        const targetHamperLink = Array.from(headerNav.querySelectorAll("a.nav-link")).find(a => {
            const href = a.getAttribute("href") || "";
            const txt = (a.textContent || "").trim().toLowerCase();
            return href.includes("/hamper") || txt === "hamper" || txt === "hamper ▾" || txt === "hamper \u25be";
        });

        if (targetHamperLink && !targetHamperLink.closest(".site-nav-dropdown")) {
            targetHamperLink.innerHTML = `<span>Hamper</span> ${SVG_CHEVRON_DOWN}`;
            targetHamperLink.removeAttribute("onclick");

            const hWrapper = document.createElement("div");
            hWrapper.className = "site-nav-dropdown wg-nav-mobile-only mobile-expanded";
            targetHamperLink.parentNode.insertBefore(hWrapper, targetHamperLink);
            hWrapper.appendChild(targetHamperLink);

            targetHamperLink.addEventListener("click", function (e) {
                if (window.innerWidth <= 1024) {
                    e.preventDefault();
                    hWrapper.classList.toggle("mobile-expanded");
                }
            });

            const hMenu = document.createElement("div");
            hMenu.className = "site-nav-dropdown-menu";
            hMenu.innerHTML = `
                <div class="site-nav-dropdown-card">
                    <a href="/hamper/" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title">The Welcome Hamper &rarr;</span>
                        <span class="site-nav-dropdown-sub">New resident program &amp; application</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/hamper/wallet.html" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Resident Digital Wallet &rarr;</span>
                        <span class="site-nav-dropdown-sub">View coupons, QR codes &amp; 6-digit codes</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/hamper/redeem.html" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Redemptions &rarr;</span>
                        <span class="site-nav-dropdown-sub">Redeem Welcome Hamper coupon codes</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/hamper/apply.html" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Business Hamper Application &rarr;</span>
                        <span class="site-nav-dropdown-sub">Submit your business info &amp; newcomer offer</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/advertise" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Advertise here &rarr;</span>
                        <span class="site-nav-dropdown-sub">Sponsor Quick Search keywords on Welcome East Gwillimbury</span>
                    </a>
                </div>
            `;
            hWrapper.appendChild(hMenu);
        }

        // Remove any standalone newsletter links from nav
        Array.from(headerNav.querySelectorAll("a.nav-link")).forEach(a => {
            const href = a.getAttribute("href") || "";
            const txt = (a.textContent || "").trim().toLowerCase();
            if (href === "/subscribe" || (txt.includes("newsletter") && !href.includes("/news/newsroom.html"))) {
                a.remove();
            }
        });

        // Find the actual News link
        const targetNewsLink = Array.from(headerNav.querySelectorAll("a.nav-link")).find(a => {
            const href = a.getAttribute("href") || "";
            const txt = (a.textContent || "").trim().toLowerCase();
            return href === "/news/newsroom.html" || href.startsWith("/news/") || txt === "news" || txt === "news ▾" || txt === "news \u25be";
        });

        if (targetNewsLink && !targetNewsLink.closest(".site-nav-dropdown")) {
            targetNewsLink.innerHTML = `<span>News</span> ${SVG_CHEVRON_DOWN}`;
            targetNewsLink.removeAttribute("onclick");

            const wrapper = document.createElement("div");
            wrapper.className = "site-nav-dropdown wg-nav-mobile-only mobile-expanded";
            targetNewsLink.parentNode.insertBefore(wrapper, targetNewsLink);
            wrapper.appendChild(targetNewsLink);

            targetNewsLink.addEventListener("click", function (e) {
                if (window.innerWidth <= 1024) {
                    e.preventDefault();
                    wrapper.classList.toggle("mobile-expanded");
                }
            });

            const menu = document.createElement("div");
            menu.className = "site-nav-dropdown-menu";
            menu.innerHTML = `
                <div class="site-nav-dropdown-card">
                    <a href="/news/newsroom.html" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title">Community Newsroom &rarr;</span>
                        <span class="site-nav-dropdown-sub">Local community news &amp; announcements</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/press" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Press Releases &rarr;</span>
                        <span class="site-nav-dropdown-sub">Verified local business citations &amp; pressroom</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/subscribe" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title">Subscribe to Newsletter &rarr;</span>
                        <span class="site-nav-dropdown-sub">Weekly local updates direct to your inbox</span>
                    </a>
                    <div class="site-nav-dropdown-divider"></div>
                    <a href="/newsletter" class="site-nav-dropdown-item" onclick="window.toggleNavDrawer(false)">
                        <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Past Editions &amp; Archives &rarr;</span>
                        <span class="site-nav-dropdown-sub">Read previous weekly community issues</span>
                    </a>
                </div>
            `;
            wrapper.appendChild(menu);
        }

        // Mark standalone Businesses and Weather links as mobile-drawer-only (on desktop they live inside "More")
        Array.from(headerNav.querySelectorAll("a.nav-link")).forEach(a => {
            const h = (a.getAttribute("href") || "").toLowerCase();
            const t = (a.textContent || "").toLowerCase();
            if (h.startsWith("/directory") || h.startsWith("/weather") || t.includes("weather") || t.includes("businesses")) {
                a.classList.add("wg-nav-mobile-only");
            }
        });
        Array.from(headerNav.querySelectorAll(".site-nav-dropdown:not(.site-nav-more-dropdown)")).forEach(d => {
            d.classList.add("wg-nav-mobile-only");
        });

        // Inject Desktop "More" Dropdown (matching React Navbar.jsx: Events • Dining • Sales • More)
        if (!headerNav.querySelector(".site-nav-more-dropdown")) {
            const moreWrap = document.createElement("div");
            moreWrap.className = "site-nav-dropdown site-nav-more-dropdown wg-nav-desktop-only";
            moreWrap.innerHTML = `
                <a href="/directory" class="nav-link site-nav-more-trigger" onclick="event.preventDefault(); this.parentNode.classList.toggle('open');">
                    <span>More</span> ${SVG_CHEVRON_DOWN}
                </a>
                <div class="site-nav-dropdown-menu site-nav-more-menu">
                    <div class="site-nav-dropdown-card site-nav-more-grid">
                        <div class="site-nav-more-col">
                            <a href="/directory" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title">Businesses Directory &rarr;</span>
                                <span class="site-nav-dropdown-sub">Browse 445+ verified local businesses</span>
                            </a>
                            <a href="/offers" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">All Local Offers &amp; Perks &rarr;</span>
                                <span class="site-nav-dropdown-sub">Partner discounts &amp; welcome perks</span>
                            </a>
                            <a href="/weather" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">7-Day Community Weather &rarr;</span>
                                <span class="site-nav-dropdown-sub">Local forecast across East Gwillimbury</span>
                            </a>
                            <div class="site-nav-dropdown-divider"></div>
                            <div class="site-nav-more-section-label">News &amp; Newsletter</div>
                            <a href="/news/newsroom.html" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title">Community Newsroom &rarr;</span>
                                <span class="site-nav-dropdown-sub">90-day local news &amp; town notices</span>
                            </a>
                            <a href="/press" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Press Releases &rarr;</span>
                                <span class="site-nav-dropdown-sub">Verified local business citations &amp; pressroom</span>
                            </a>
                            <a href="/subscribe" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Subscribe to Newsletter &rarr;</span>
                                <span class="site-nav-dropdown-sub">Twice-weekly Monday &amp; Thursday editions</span>
                            </a>
                            <a href="/newsletter" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Past Editions &amp; Archives &rarr;</span>
                                <span class="site-nav-dropdown-sub">Read previous community issues</span>
                            </a>
                        </div>
                        <div class="site-nav-more-col site-nav-more-col-right">
                            <div class="site-nav-more-section-label">Welcome Hamper</div>
                            <a href="/hamper/" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title">The Welcome Hamper &rarr;</span>
                                <span class="site-nav-dropdown-sub">New resident program &amp; application</span>
                            </a>
                            <a href="/hamper/wallet.html" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Resident Digital Wallet &rarr;</span>
                                <span class="site-nav-dropdown-sub">View coupons, QR codes &amp; 6-digit codes</span>
                            </a>
                            <a href="/hamper/redeem.html" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Redemptions &rarr;</span>
                                <span class="site-nav-dropdown-sub">Redeem Welcome Hamper coupon codes</span>
                            </a>
                            <a href="/hamper/apply.html" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Business Hamper Application &rarr;</span>
                                <span class="site-nav-dropdown-sub">Submit your business info &amp; newcomer offer</span>
                            </a>
                            <div class="site-nav-dropdown-divider"></div>
                            <a href="/advertise" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Advertise here &rarr;</span>
                                <span class="site-nav-dropdown-sub">Sponsor Quick Search &amp; Photo Gallery on Welcome East Gwillimbury</span>
                            </a>
                            <a href="/claim-benefits" class="site-nav-dropdown-item">
                                <span class="site-nav-dropdown-title" style="color: #1f2937 !important;">Claim Your Business &amp; Free Reports &rarr;</span>
                                <span class="site-nav-dropdown-sub">Free weekly &amp; monthly local visibility reports</span>
                            </a>
                        </div>
                    </div>
                </div>
            `;
            headerNav.appendChild(moreWrap);
            document.addEventListener("click", function (ev) {
                if (!moreWrap.contains(ev.target)) moreWrap.classList.remove("open");
            });
        }

        // Enforce canonical navigation order in DOM:
        // Events (0) -> Dining (1) -> Sales (2) -> More (3, desktop) -> Businesses (4, mobile) -> Weather (5, mobile) -> Hamper (6, mobile) -> News (7, mobile)
        const getNavItemRank = (el) => {
            if (el.classList && el.classList.contains("site-nav-more-dropdown")) return 3;
            const a = el.tagName === "A" ? el : el.querySelector("a");
            if (!a) return 999;
            const h = (a.getAttribute("href") || "").toLowerCase();
            const t = (a.textContent || "").toLowerCase();
            if (h.startsWith("/events")) return 0;
            if (h.startsWith("/dining")) return 1;
            if (h.startsWith("/sales")) return 2;
            if (h.startsWith("/directory")) return 4;
            if (h.startsWith("/weather") || t.includes("weather")) return 5;
            if (h.startsWith("/hamper") || t.includes("hamper")) return 6;
            if (h.startsWith("/news") || t.includes("news")) return 7;
            return 999;
        };

        const authContainer = headerNav.querySelector(".site-header-auth");
        const navItems = Array.from(headerNav.children).filter(el =>
            !el.classList.contains("drawer-header-mobile") && !el.classList.contains("site-header-auth") && el.id !== "wg-mobile-drawer-logout-wrap"
        );
        navItems.sort((a, b) => getNavItemRank(a) - getNavItemRank(b));
        navItems.forEach(el => {
            if (authContainer) {
                headerNav.insertBefore(el, authContainer);
            } else {
                headerNav.appendChild(el);
            }
        });

        // Ensure "GET THE NEWSLETTER" coral button is in authContainer matching React Navbar.jsx
        if (authContainer) {
            let nlBtn = authContainer.querySelector(".nav-newsletter-btn");
            if (!nlBtn) {
                nlBtn = document.createElement("a");
                nlBtn.href = "/subscribe";
                nlBtn.className = "nav-newsletter-btn";
                nlBtn.innerHTML = `${SVG_MAIL} <span>Get the Newsletter</span>`;
                authContainer.insertBefore(nlBtn, authContainer.firstChild);
            }
        }
    }

    // Close mobile drawer on Escape key
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
            window.toggleNavDrawer(false);
        }
    });

    // 2. Standardize Footer Accordion & Redemptions link across all static pages.
    //    On desktop (>= 1024px) columns are open; on mobile/tablet (< 1024px) accordions start collapsed.
    (function standardizeStaticFooter() {
        const footer = document.querySelector("footer.site-footer");
        if (!footer) return;
        footer.querySelectorAll(".footer-col").forEach(function (col) {
            if (col.querySelector("details.footer-accordion")) return;
            const heading = col.querySelector("h4.footer-heading");
            const links = col.querySelector("ul.footer-links");
            if (!heading || !links) return;
            const details = document.createElement("details");
            details.className = "footer-accordion";
            const summary = document.createElement("summary");
            summary.className = "footer-heading";
            summary.innerHTML = "<span>" + heading.innerHTML + "</span><span class=\"footer-accordion-icon\">&#9660;</span>";
            details.appendChild(summary);
            heading.replaceWith(details);
            details.appendChild(links);
        });

        // Ensure Redemptions (/hamper/redeem.html) is linked under Submissions in the footer
        if (!footer.querySelector('a[href="/hamper/redeem.html"]')) {
            const hamperLink = footer.querySelector('a[href="/hamper/"]');
            if (hamperLink && hamperLink.closest("li") && hamperLink.closest("ul.footer-links")) {
                const li = document.createElement("li");
                li.innerHTML = '<a href="/hamper/redeem.html">&#127903;&#65039; Redemptions (Hamper Codes)</a>';
                hamperLink.closest("li").insertAdjacentElement("afterend", li);
            }
        }

        function syncFooterAccordionsForViewport() {
            const isDesktop = window.innerWidth >= 1024;
            footer.querySelectorAll("details.footer-accordion").forEach(function (d) {
                if (isDesktop) {
                    d.setAttribute("open", "");
                } else {
                    d.removeAttribute("open");
                }
            });
        }
        syncFooterAccordionsForViewport();
        let lastWasDesktop = window.innerWidth >= 1024;
        window.addEventListener("resize", function () {
            const nowDesktop = window.innerWidth >= 1024;
            if (nowDesktop !== lastWasDesktop) {
                lastWasDesktop = nowDesktop;
                syncFooterAccordionsForViewport();
            }
        });
    })();

    (function injectStaticMobileBottomNav() {
        if (document.getElementById("wg-mobile-bottom-nav")) return;

        const style = document.createElement("style");
        style.textContent = `
            #wg-mobile-bottom-nav {
                position: fixed;
                left: 0;
                right: 0;
                bottom: 0;
                z-index: 9990;
                background: #041e30;
                color: #ffffff;
                border-top: 4px solid #ef5a3c;
                padding: 0 4px env(safe-area-inset-bottom, 0px);
                display: flex;
                align-items: stretch;
                justify-content: space-around;
                font-family: inherit;
            }
            #wg-mobile-bottom-nav a,
            #wg-mobile-bottom-nav button {
                flex: 1 1 0%;
                min-width: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 2px;
                min-height: 56px;
                padding: 0 2px;
                color: #e0f2fe;
                background: transparent;
                border: 0;
                cursor: pointer;
                text-decoration: none;
                font-size: 11px;
                font-weight: 800;
                letter-spacing: -0.01em;
                font-family: inherit;
            }
            #wg-mobile-bottom-nav span.wg-mbn-label {
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                max-width: 100%;
            }
            #wg-mobile-bottom-nav a:hover,
            #wg-mobile-bottom-nav button:hover { color: #fde047; }
            #wg-mobile-bottom-nav .wg-mbn-submit { color: #ffffff; }
            #wg-mobile-bottom-nav .wg-mbn-plus {
                width: 28px;
                height: 28px;
                border-radius: 9999px;
                background: #dc2626;
                color: #ffffff;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 18px;
                line-height: 1;
            }
            body { padding-bottom: 68px; }
        `;
        document.head.appendChild(style);

        const nav = document.createElement("nav");
        nav.id = "wg-mobile-bottom-nav";
        nav.setAttribute("aria-label", "Quick links");
        nav.innerHTML = `
            <button type="button" id="wg-mbn-bugs" aria-label="Report a bug">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/></svg>
                <span class="wg-mbn-label">Bugs</span>
            </button>
            <a href="/events">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span class="wg-mbn-label">Events</span>
            </a>
            <a href="/this-weekend">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8L20 10.7l-5.8 1.9L12 19l-1.9-6.4L4 10.7l6.1-1.9z"/></svg>
                <span class="wg-mbn-label">Weekend</span>
            </a>
            <a href="/subscribe">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fca5a5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                <span class="wg-mbn-label">News</span>
            </a>
            <a href="/submission" class="wg-mbn-submit">
                <span class="wg-mbn-plus" aria-hidden="true">+</span>
                <span class="wg-mbn-label">Submit</span>
            </a>
            <a href="/discovery" id="wg-mbn-ask" aria-label="Ask Assistant">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span class="wg-mbn-label">Ask</span>
            </a>
        `;
        document.body.appendChild(nav);

        function openStaticBugModal() {
            let modal = document.getElementById("wg-static-bug-modal");
            if (!modal) {
                modal = document.createElement("div");
                modal.id = "wg-static-bug-modal";
                modal.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.6);display:flex;align-items:center;justify-content:center;padding:16px;";
                modal.innerHTML = `
                    <div style="background:#fff;color:#0f172a;border-radius:20px;max-width:460px;width:100%;padding:22px;box-shadow:0 20px 45px rgba(0,0,0,0.25);font-family:inherit;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
                            <h3 style="margin:0;font-size:20px;font-weight:900;">Report a Bug</h3>
                            <button type="button" id="wg-static-bug-close" aria-label="Close" style="min-width:44px;min-height:44px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;font-size:20px;font-weight:800;cursor:pointer;">&times;</button>
                        </div>
                        <form id="wg-static-bug-form" style="display:grid;gap:10px;">
                            <label style="font-size:16px;font-weight:700;">What went wrong? *
                                <textarea id="wg-static-bug-msg" rows="4" required minlength="10" maxlength="500" placeholder="Describe the issue you saw on this page..." style="width:100%;margin-top:4px;padding:10px;border:1px solid #cbd5e1;border-radius:10px;font-size:16px;box-sizing:border-box;"></textarea>
                            </label>
                            <label style="font-size:16px;font-weight:700;">Your Email (optional)
                                <input type="email" id="wg-static-bug-email" placeholder="you@example.com" style="width:100%;margin-top:4px;padding:10px;border:1px solid #cbd5e1;border-radius:10px;font-size:16px;box-sizing:border-box;">
                            </label>
                            <div id="wg-static-bug-status" style="font-size:16px;font-weight:700;"></div>
                            <button type="submit" id="wg-static-bug-submit" style="min-height:48px;border:0;border-radius:12px;background:#00008b;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">Send Bug Report</button>
                        </form>
                    </div>`;
                document.body.appendChild(modal);
                modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.style.display = "none"; });
                document.getElementById("wg-static-bug-close")?.addEventListener("click", () => { modal.style.display = "none"; });
                document.getElementById("wg-static-bug-form")?.addEventListener("submit", async (ev) => {
                    ev.preventDefault();
                    const msgEl = document.getElementById("wg-static-bug-msg");
                    const emailEl = document.getElementById("wg-static-bug-email");
                    const stEl = document.getElementById("wg-static-bug-status");
                    const subBtn = document.getElementById("wg-static-bug-submit");
                    const msg = String(msgEl?.value || "").trim();
                    if (msg.length < 10) { if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Please write at least 10 characters."; } return; }
                    if (subBtn) subBtn.disabled = true;
                    if (stEl) { stEl.style.color = "#334155"; stEl.textContent = "Sending..."; }
                    const payload = {
                        name: "Staff / Visitor",
                        email: String(emailEl?.value || "").trim(),
                        page_url: window.location.href,
                        message: msg,
                        recipient: "contact@" + window.location.hostname.replace(/^www\./, ""),
                        created_at: new Date().toISOString(),
                        status: "new"
                    };
                    let ok = false;
                    const c = window.GeorginaStore && window.GeorginaStore.getClient();
                    try {
                        if (c && c.functions) {
                            const { data: fnData, error: fnErr } = await c.functions.invoke("send-email", {
                                body: {
                                    formType: "bug_report",
                                    record: {
                                        report_type: "bug_report",
                                        name: payload.name,
                                        email: payload.email,
                                        page_url: payload.page_url,
                                        message: payload.message
                                    }
                                }
                            });
                            if (!fnErr && fnData?.success !== false) ok = true;
                        } else {
                            const cfg = window.GEORGINA_CONFIG || {};
                            if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
                                const efRes = await fetch(cfg.SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/send-email", {
                                    method: "POST",
                                    headers: {
                                        "Content-Type": "application/json",
                                        "apikey": cfg.SUPABASE_ANON_KEY,
                                        "Authorization": "Bearer " + cfg.SUPABASE_ANON_KEY
                                    },
                                    body: JSON.stringify({
                                        formType: "bug_report",
                                        record: {
                                            report_type: "bug_report",
                                            name: payload.name,
                                            email: payload.email,
                                            page_url: payload.page_url,
                                            message: payload.message
                                        }
                                    })
                                });
                                if (efRes.ok) ok = true;
                            }
                        }
                    } catch (_) {}
                    try {
                        if (c) { const { error } = await c.from("bug_reports").insert([payload]); if (!error) ok = true; }
                    } catch (_) {}
                    if (subBtn) subBtn.disabled = false;
                    if (ok) {
                        if (stEl) { stEl.style.color = "#047857"; stEl.textContent = "Thank you! Your bug report was sent."; }
                        if (msgEl) msgEl.value = "";
                        setTimeout(() => { modal.style.display = "none"; if (stEl) stEl.textContent = ""; }, 1500);
                    } else {
                        if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Could not send right now. Please try again."; }
                    }
                });
            }
            modal.style.display = "flex";
        }

        document.getElementById("wg-mbn-bugs")?.addEventListener("click", openStaticBugModal);
    })();

    const client = window.GeorginaStore ? window.GeorginaStore.getClient() : null;
    const logoutBtn = document.getElementById("btn-logout");
    const userBadge = document.getElementById("user-badge");
    const loginLinks = document.querySelectorAll('#nav-login-btn, .nav-login-btn');

    function escapeHtmlSafe(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    const ADMIN_EMAIL_ALLOWLIST = [
        "cheerfulweb@gmail.com",
        "stillcheerful@gmail.com",
        "admin@welcomeeg.ca",
        "info@welcomeeg.ca",
        "editorial@welcomeeg.ca",
        "support@welcomeeg.ca",
        "robert@welcomeeg.ca"
    ];

    let activeEmail = null;
    let isVerifiedStaff = false;
    // staffRole: "super_admin" | "admin" | "editorial" (drives the account button label and which menu links show)
    let staffRole = "admin";
    const SUPER_ADMIN_EMAILS = ["cheerfulweb@gmail.com", "stillcheerful@gmail.com", "admin@welcomeeg.ca", "contact@welcomeeg.ca"];

    // ------------------------------------------------------------------------
    // Staff menu: ONE entry per destination. The link name comes from the
    // destination page, so the same page is never listed twice under two names.
    // Keep this list identical to site-src/src/utils/staffMenu.js.
    // Tiers: "editorial" = every staff role, "admin" = Admin and Super Admin only.
    // ------------------------------------------------------------------------
    const WG_STAFF_MENU = [
        { title: "Review & Approvals", items: [
            ["/submission", "Add Event / Dining / Sale / Business", "&#10133;", "editorial"],
            ["/staff/admin-approvals.html", "Approvals Queue", "&#128203;", "editorial"],
            ["/staff/admin-approvals.html?view=import", "Import from URL", "&#11015;&#65039;", "editorial"],
            ["/staff/unverified.html", "Unverified Submissions", "&#9993;&#65039;", "editorial"],
            ["/staff/ask-wg.html", "Ask WEG Chats & Leads", "&#128172;", "admin"],
            ["/staff/maps.html", "York Region Lights", "&#127876;", "admin"],
            ["/staff/snap-read.html", "Import by Image", "&#128248;", "editorial"]
        ] },
        { title: "Advertising Management", items: [
            ["/staff/search-sponsors.html", "Quick Search Sponsors", "&#11088;", "admin"],
            ["/staff/spotlight.html", "Spotlight Schedule", "&#128294;", "admin"],
            ["/staff/gallery.html", "Home Gallery Ads", "&#128444;&#65039;", "admin"],
            ["/staff/newsletter-ads.html", "Newsletter Ad Inserts", "&#128240;", "admin"],
            ["/staff/facebook-blast.html", "Facebook Post Blast", "&#128227;", "admin"]
        ] },
        { title: "Newsletter & Social", items: [
            ["/staff/subscribers.html", "Newsletter Subscribers", "&#128231;", "admin"],
            ["/staff/special-edition.html", "Special Edition Studio", "&#10024;", "editorial"],
            ["/staff/test.html", "Test Newsletter Dispatch", "&#128232;", "admin"],
            ["/staff/admin-approvals.html?view=facebook", "Facebook Post Copy", "&#128203;", "editorial"]
        ] },
        { title: "Directory & Newsroom", items: [
            ["/staff/businesses.html", "Business Directory Editor", "&#127970;", "admin"],
            ["/staff/claimed-businesses.html", "Claimed Business Manager", "&#128188;", "admin"],
            ["/hamper/admin.html", "Welcome Hamper Admin", "&#127873;", "admin"],
            ["/staff/sources.html", "Newsroom & RSS Sources", "&#128240;", "admin"],
            ["/news/newsroom.html", "90-Day Newsroom Calendar", "&#128240;", "editorial"],
            ["/staff/pressroom.html", "Pressroom Releases", "&#128226;", "admin"],
            ["/press", "Public Pressroom", "&#128240;", "editorial"]
        ] },
        { title: "Reports & Tools", items: [
            ["/staff/trusted-publishers.html", "Trusted Auto-Approve Permissions", "&#9989;", "admin"],
            ["/staff/corrections.html", "Statements of Correction", "&#9878;&#65039;", "editorial"],
            ["/staff/clicks.html", "Click Report", "&#128200;", "admin"],
            ["/business/index.html", "Business & Admin Stats Portal", "&#128202;", "admin"],
            ["/staff/lead-hunter.html", "Lead Hunter (Google Import)", "&#127919;", "admin"],
            ["/staff/audit.html", "Crawl Audit & Pipeline Runner", "&#9881;&#65039;", "admin"],
            ["/staff/sitemap.html", "Sitemap & IndexNow", "&#128506;", "admin"],
            ["/staff/blacklist.html", "URL Blacklist Manager", "&#128683;", "admin"],
            ["/staff/backup.html", "Full Backup & Recovery", "&#128190;", "admin"],
            ["/staff/create-account.html", "Create Account (Admins)", "&#128100;", "super_admin"]
        ] }
    ];

    function staffTierAllowed(tier, role) {
        const r = String(role || "").toLowerCase().trim();
        if (tier === "editorial") return true;
        if (tier === "admin") return r === "super_admin" || r === "second_admin" || r === "admin" || r === "viewer";
        if (tier === "super_admin") return r === "super_admin";
        return false;
    }

    function buildStaffMenuHtml(role) {
        const linkStyle = "display:flex;align-items:center;gap:8px;min-height:44px;padding:10px 16px;font-size:16px;font-weight:700;color:#1f2937;text-decoration:none;";
        const headStyle = "list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:10px 16px;font-size:16px;font-weight:900;text-transform:uppercase;color:#1e3a8a;letter-spacing:0.06em;user-select:none;";
        return WG_STAFF_MENU.map(function (g) {
            let hasCurrent = false;
            const rows = g.items.filter(function (it) { return staffTierAllowed(it[3], role); }).map(function (it) {
                const parts = it[0].split("?");
                const q = window.location.search || "";
                const current = window.location.pathname === parts[0] && (parts[1] ? q.indexOf(parts[1]) !== -1 : q.indexOf("view=import") === -1);
                if (current) hasCurrent = true;
                const onclick = it[0].indexOf("view=import") !== -1
                    ? " onclick=\"if (window.switchApprovalsView && /admin-approvals\\.html$/.test(location.pathname)) { event.preventDefault(); switchApprovalsView('import'); }\""
                    : "";
                return "<a href=\"" + it[0] + "\"" + (current ? " aria-current=\"page\"" : "") + onclick + " style=\"" + linkStyle + (current ? "background:#eff6ff;color:#00008b;" : "") + "\">" + it[2] + " " + it[1].replace(/&/g, "&amp;") + "</a>";
            }).join("");
            if (!rows) return "";
            return "<details style=\"border-bottom: 1px solid #f1f5f9;\"" + (hasCurrent ? " open" : "") + "><summary style=\"" + headStyle + "\"><span>" + g.title.replace(/&/g, "&amp;") + "</span><span style=\"font-size:10px;opacity:0.7;\">&#9662;</span></summary><div style=\"padding-bottom:4px;\">" + rows + "</div></details>";
        }).join("");
    }

    async function performStaticLogout() {
        try {
            localStorage.removeItem("wg_wallet_email");
            localStorage.removeItem("wg_user_email");
            localStorage.removeItem("wg_user_role");
            localStorage.removeItem("gd_auth_user");
        } catch (_) {}
        if (client) {
            try { await client.auth.signOut(); } catch (_) {}
        }
        window.location.href = window.location.pathname.indexOf("/staff/") !== -1 ? "/staff/login.html" : "/news/login.html";
    }

    function ensureMobileDrawerLogout(isSignedIn) {
        const existingWrap = document.getElementById("wg-mobile-drawer-logout-wrap");
        if (!isSignedIn) {
            if (existingWrap) existingWrap.remove();
            return;
        }
        const drawerNav = document.querySelector(".site-header-nav");
        if (!drawerNav) return;
        let drawerLogoutWrap = existingWrap;
        if (!drawerLogoutWrap) {
            drawerLogoutWrap = document.createElement("div");
            drawerLogoutWrap.id = "wg-mobile-drawer-logout-wrap";
            drawerLogoutWrap.className = "wg-nav-mobile-only";
            drawerLogoutWrap.style.cssText = "padding: 0 0 8px 0; width: 100%; box-sizing: border-box;";
            const drawerLogoutBtn = document.createElement("button");
            drawerLogoutBtn.id = "mobile-drawer-logout-btn";
            drawerLogoutBtn.type = "button";
            drawerLogoutBtn.textContent = "Log Out";
            drawerLogoutBtn.style.cssText = "display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;padding:10px 16px;border-radius:12px;background:#e11d48;color:#ffffff;border:none;font-size:16px;font-weight:900;text-transform:uppercase;letter-spacing:0.05em;cursor:pointer;";
            drawerLogoutBtn.onclick = function () {
                window.toggleNavDrawer(false);
                performStaticLogout();
            };
            drawerLogoutWrap.appendChild(drawerLogoutBtn);
            const drawerHeader = drawerNav.querySelector(".drawer-header-mobile");
            if (drawerHeader && drawerHeader.parentNode === drawerNav) {
                drawerHeader.insertAdjacentElement("afterend", drawerLogoutWrap);
            } else {
                drawerNav.insertBefore(drawerLogoutWrap, drawerNav.firstChild);
            }
        }
    }

    window.syncHeaderAuthBadge = function (emailInput, verifiedStaffFlag) {
        if (!emailInput) {
            document.body.classList.remove("user-authenticated", "wg-staff-mobile-clean");
            ensureMobileDrawerLogout(false);
            const oldBar = document.getElementById("wg-admin-bar");
            if (oldBar) oldBar.remove();
            return;
        }
        document.body.classList.add("user-authenticated");
        ensureMobileDrawerLogout(true);

        const badgeEl = document.getElementById("user-badge");
        if (!badgeEl) return;
        const cleanBadgeEmail = String(emailInput).replace(/^[\u2713\s]+/, "").replace(/\s*\(Admin\)\s*$/i, "").trim();
        const safeEmailHtml = escapeHtmlSafe(cleanBadgeEmail);
        const cleanCheck = cleanBadgeEmail.toLowerCase();
        if (SUPER_ADMIN_EMAILS.includes(cleanCheck)) staffRole = "super_admin";
        else if (cleanCheck.startsWith("editorial@")) staffRole = "editorial";
        const showStaff = typeof verifiedStaffFlag === "boolean" ? verifiedStaffFlag : isVerifiedStaff;

        const roleLabels = { super_admin: "Super Admin", second_admin: "2nd Admin", admin: "Admin", content_admin: "Content Admin", editorial: "Editorial", viewer: "Viewer" };
        badgeEl.innerHTML = `${SVG_USER} <span style="overflow:hidden;text-overflow:ellipsis;max-width:140px;display:inline-block;vertical-align:middle;">${showStaff ? (roleLabels[staffRole] || 'Admin') : safeEmailHtml}</span> ${SVG_CHEVRON_DOWN}`;
        badgeEl.style.display = "inline-flex";
        badgeEl.style.alignItems = "center";
        badgeEl.style.gap = "6px";
        badgeEl.style.backgroundColor = "rgba(238, 246, 251, 0.95)";
        badgeEl.style.color = "#0b3b5c";
        badgeEl.style.fontWeight = "800";
        badgeEl.style.padding = "7px 14px";
        badgeEl.style.borderRadius = "9999px";
        badgeEl.style.border = "1px solid #a9d0ea";
        badgeEl.style.fontSize = "12px";
        badgeEl.style.cursor = "pointer";
        badgeEl.title = showStaff ? "Staff Operations & Account Menu" : "Account Menu";

        // Remove legacy top-bar quick Approvals & Logout pills on Tablet/Mobile; Logout now lives first inside the hamburger drawer
        document.body.classList.toggle("wg-staff-mobile-clean", Boolean(showStaff));
        const oldQuickApprovals = document.getElementById("mobile-quick-approvals-badge");
        if (oldQuickApprovals) oldQuickApprovals.remove();
        const oldQuickLogout = document.getElementById("mobile-quick-logout-btn");
        if (oldQuickLogout) oldQuickLogout.remove();

        let wrap = badgeEl.closest(".site-account-dropdown-wrap");
        if (!wrap && badgeEl.parentNode) {
            wrap = document.createElement("div");
            wrap.className = "site-account-dropdown-wrap";
            badgeEl.parentNode.insertBefore(wrap, badgeEl);
            wrap.appendChild(badgeEl);
        }
        if (!wrap) return;

        let popover = wrap.querySelector(".site-account-popover");
        if (!popover) {
            popover = document.createElement("div");
            popover.className = "site-account-popover";
            popover.style.maxHeight = "75vh";
            popover.style.overflowY = "auto";
            wrap.appendChild(popover);

            badgeEl.onclick = function (e) {
                e.stopPropagation();
                wrap.classList.toggle("open");
            };

            document.addEventListener("click", function (e) {
                if (!wrap.contains(e.target)) {
                    wrap.classList.remove("open");
                }
            });
        }

        const staffSectionHtml = showStaff
            ? ""
            : `
                <div style="padding: 8px 16px; border-bottom: 1px solid #f1f5f9;">
                    <a href="/submit-event" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:10px;background:#eff6ff;color:#00008b;font-size:12px;font-weight:800;text-decoration:none;">
                        <span>Submit Community Event</span>
                        <span>&rsaquo;</span>
                    </a>
                </div>
            `;

        function renderAdminMenuBar(isStaffUser, role) {
            const existingBar = document.getElementById("wg-admin-bar");
            if (!isStaffUser) {
                if (existingBar) existingBar.remove();
                return;
            }
            if (!document.getElementById("wg-admin-bar-fallback-css")) {
                const fbStyle = document.createElement("style");
                fbStyle.id = "wg-admin-bar-fallback-css";
                fbStyle.textContent = `
                    .wg-admin-bar { position: relative !important; z-index: 950 !important; background: #0b3b5c !important; color: #ffffff !important; border-top: 1px solid rgba(255,255,255,0.16) !important; width: 100% !important; max-width: 100% !important; }
                    .wg-admin-bar-row { max-width: 1440px; margin: 0 auto; padding: 6px 12px; display: flex; align-items: center; gap: 6px; overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; }
                    @media (min-width: 1025px) { .wg-admin-bar-row { justify-content: center; } }
                    .wg-admin-bar-approvals { flex: 0 0 auto; display: inline-flex; align-items: center; min-height: 44px; padding: 6px 14px; border-radius: 9999px; background: #fcd34d !important; color: #051b2e !important; font-size: max(16px, 1rem) !important; font-weight: 900 !important; text-decoration: none !important; white-space: nowrap; }
                    .wg-admin-bar-btn { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 5px; min-height: 44px; padding: 6px 12px; border-radius: 9999px !important; border: none !important; background: transparent !important; color: #ffffff !important; font-size: max(16px, 1rem) !important; font-weight: 700 !important; cursor: pointer; white-space: nowrap; }
                    .wg-admin-bar-btn:hover { background: rgba(255,255,255,0.14) !important; }
                    .wg-admin-bar-btn.active { background: #ffffff !important; color: #0b3b5c !important; }
                    .wg-admin-bar-panel { position: absolute !important; left: 0 !important; right: 0 !important; top: 100% !important; z-index: 999 !important; max-height: 75vh !important; overflow-y: auto !important; background: #ffffff !important; color: #0f172a !important; border-top: 1px solid #e2e8f0 !important; border-bottom: 2px solid #cbd5e1 !important; box-shadow: 0 18px 36px -10px rgba(8,43,69,0.32) !important; }
                    @media (max-width: 1024px) {
                        .wg-admin-bar-panel { left: 0 !important; right: 0 !important; width: 100% !important; }
                        body.wg-staff-mobile-clean .site-header-nav > a.nav-link,
                        body.wg-staff-mobile-clean .site-header-nav > .site-nav-more-dropdown { display: none !important; }
                    }
                    .wg-admin-bar-grid { max-width: 1440px; margin: 0 auto; padding: 12px 16px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 8px; }
                    .wg-admin-bar-link { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 14px; border-radius: 10px; border: 1px solid #f1f5f9; font-size: max(16px, 1rem) !important; font-weight: 700 !important; color: #1f2937 !important; text-decoration: none !important; }
                    .wg-admin-bar-link:hover, .wg-admin-bar-link.current { background: #eff6ff !important; color: #00008b !important; border-color: #bfdbfe !important; }
                    .mobile-quick-logout-btn { display: none; background: #e11d48 !important; color: #ffffff !important; border: none !important; border-radius: 9999px !important; font-weight: 800 !important; font-size: max(16px, 1rem) !important; min-height: 44px !important; padding: 0 14px !important; margin-left: 6px !important; cursor: pointer; flex-shrink: 0; white-space: nowrap; }
                    @media (max-width: 1024px) {
                        body.wg-staff-mobile-clean .site-header-auth,
                        body.user-authenticated .site-header-auth { display: none !important; }
                    }
                    .wg-guide-bookmark-wrap { margin: 0 0 16px 0; }
                    .wg-guide-bookmark-link { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 16px; border-radius: 9999px; background: #eff6ff; border: 1.5px solid #93c5fd; color: #00008b !important; font-size: max(16px, 1rem) !important; font-weight: 800; text-decoration: none !important; cursor: pointer; }
                    .wg-guide-bookmark-link:hover { background: #dbeafe; border-color: #00008b; }
                    .wg-beginners-guides-bottom { margin-top: 32px; padding-top: 20px; border-top: 2px solid #e2e8f0; scroll-margin-top: 130px; }
                    .wg-beginners-guides-heading { font-size: 18px; font-weight: 800; color: #00008b; margin: 0 0 12px 0; }
                `;
                document.head.appendChild(fbStyle);
            }
            const header = document.querySelector(".site-header");
            if (!header) return;
            const groups = WG_STAFF_MENU.map(function (g) {
                return {
                    title: g.title,
                    items: g.items.filter(function (it) { return staffTierAllowed(it[3], role); })
                };
            }).filter(function (g) { return g.items.length > 0; });

            const bar = existingBar || document.createElement("div");
            bar.id = "wg-admin-bar";
            bar.className = "wg-admin-bar";
            bar.setAttribute("role", "navigation");
            bar.setAttribute("aria-label", "Staff operations");

            let activeGroup = null;
            const buttonsHtml = groups.map(function (g, idx) {
                return `<button type="button" class="wg-admin-bar-btn" data-wg-group="${idx}" aria-expanded="false"><span>${g.title.replace(/&/g, "&amp;")}</span><span aria-hidden="true" style="font-size:11px;opacity:0.8;">&#9662;</span></button>`;
            }).join("");

            bar.innerHTML = `
                <div class="wg-admin-bar-row">
                    ${buttonsHtml}
                </div>
                <div id="wg-admin-bar-panel" class="wg-admin-bar-panel" style="display:none;"></div>
            `;

            if (!existingBar) {
                header.appendChild(bar);
            }

            const panel = bar.querySelector("#wg-admin-bar-panel");
            const btns = Array.from(bar.querySelectorAll(".wg-admin-bar-btn"));
            const closePanel = function () {
                activeGroup = null;
                panel.style.display = "none";
                panel.innerHTML = "";
                btns.forEach(function (b) {
                    b.classList.remove("active");
                    b.setAttribute("aria-expanded", "false");
                });
            };

            btns.forEach(function (btn) {
                btn.onclick = function (ev) {
                    ev.stopPropagation();
                    const idx = Number(btn.getAttribute("data-wg-group"));
                    if (activeGroup === idx) {
                        closePanel();
                        return;
                    }
                    activeGroup = idx;
                    btns.forEach(function (b) {
                        const isThis = b === btn;
                        b.classList.toggle("active", isThis);
                        b.setAttribute("aria-expanded", isThis ? "true" : "false");
                    });
                    const grp = groups[idx];
                    const q = window.location.search || "";
                    panel.innerHTML = `<div class="wg-admin-bar-grid">${grp.items.map(function (it) {
                        const parts = it[0].split("?");
                        const current = window.location.pathname === parts[0] && (parts[1] ? q.indexOf(parts[1]) !== -1 : q.indexOf("view=import") === -1);
                        const onclick = it[0].indexOf("view=import") !== -1
                            ? " onclick=\"if (window.switchApprovalsView && /admin-approvals\\.html$/.test(location.pathname)) { event.preventDefault(); switchApprovalsView('import'); }\""
                            : "";
                        return `<a href="${it[0]}" class="wg-admin-bar-link${current ? " current" : ""}"${current ? ' aria-current="page"' : ""}${onclick}>${it[2]} ${it[1].replace(/&/g, "&amp;")}</a>`;
                    }).join("")}</div>`;
                    panel.style.display = "block";
                };
            });

            if (!bar._wgOutsideBound) {
                bar._wgOutsideBound = true;
                document.addEventListener("click", function (ev) {
                    if (!bar.contains(ev.target)) closePanel();
                });
            }

            // Populate mobile hamburger drawer with >=16px Staff Operations menu when on /staff/ pages
            const drawerNav = document.querySelector(".site-header-nav");
            if (drawerNav) {
                let staffDrawerWrap = document.getElementById("wg-mobile-staff-menu-wrap");
                if (!staffDrawerWrap) {
                    staffDrawerWrap = document.createElement("div");
                    staffDrawerWrap.id = "wg-mobile-staff-menu-wrap";
                    staffDrawerWrap.className = "wg-nav-mobile-only";
                    staffDrawerWrap.style.cssText = "width:100%;flex-direction:column;align-items:stretch;border-top:1px solid #e2e8f0;margin-top:8px;padding-top:8px;";
                    const logoutWrap = document.getElementById("wg-mobile-drawer-logout-wrap");
                    if (logoutWrap && logoutWrap.parentNode === drawerNav) {
                        logoutWrap.insertAdjacentElement("afterend", staffDrawerWrap);
                    } else {
                        drawerNav.appendChild(staffDrawerWrap);
                    }
                }
                staffDrawerWrap.innerHTML = `<div style="padding:4px 16px 6px;font-size:16px;font-weight:900;color:#0b3b5c;text-transform:uppercase;letter-spacing:0.04em;">Admin &amp; Staff Menu</div>` + buildStaffMenuHtml(role);
            }
        }
        renderAdminMenuBar(showStaff, staffRole);

        popover.innerHTML = `
            <div style="padding: 0 16px 10px; border-bottom: 1px solid #f1f5f9;">
                <div style="font-size: 10px; font-weight: 900; text-transform: uppercase; color: #94a3b8; letter-spacing: 0.06em;">Signed In Account</div>
                <div style="font-size: 12px; font-weight: 800; color: #0f172a; margin-top: 2px; word-break: break-all;">${safeEmailHtml}</div>
            </div>
            ${staffSectionHtml}
            <div style="padding: 8px 16px 0; display:flex; align-items:center; justify-content:space-between;">
                <a href="/login" style="font-size:11px;font-weight:700;color:#64748b;text-decoration:none;">Switch Account</a>
                <button type="button" id="popover-logout-btn" style="background:none;border:none;font-size:11px;font-weight:900;color:#e11d48;cursor:pointer;padding:0;">Log Out</button>
            </div>
        `;

        const popLogout = popover.querySelector("#popover-logout-btn");
        if (popLogout) {
            popLogout.onclick = function () {
                performStaticLogout();
            };
        }
    };

    if (client) {
        try {
            const { data } = await client.auth.getSession();
            if (data && data.session && data.session.user) {
                activeEmail = data.session.user.email;
                const cleanSessionEmail = (activeEmail || "").trim().toLowerCase();
                if (ADMIN_EMAIL_ALLOWLIST.includes(cleanSessionEmail) || cleanSessionEmail.endsWith("@welcomeeg.ca")) {
                    isVerifiedStaff = true;
                    if (SUPER_ADMIN_EMAILS.includes(cleanSessionEmail)) staffRole = "super_admin";
                    else if (cleanSessionEmail.startsWith("editorial@")) staffRole = "editorial";
                } else {
                    try {
                        const { data: prof } = await client
                            .from("user_profiles")
                            .select("role")
                            .eq("id", data.session.user.id)
                            .maybeSingle();
                        const r = (prof && prof.role ? prof.role : "").toLowerCase().trim();
                        if (["admin", "super_admin", "second_admin", "staff", "content_admin", "editorial", "viewer"].includes(r)) {
                            isVerifiedStaff = true;
                            staffRole = r === "staff" ? "content_admin" : r;
                        }
                    } catch (_) {}
                }
            }
        } catch (_) {}
    }

    if (!activeEmail) {
        try {
            const storedWallet = localStorage.getItem("wg_wallet_email");
            const storedUser = localStorage.getItem("gd_auth_user");
            if (storedWallet && storedWallet.includes("@")) {
                activeEmail = storedWallet;
            } else if (storedUser) {
                const parsed = JSON.parse(storedUser);
                if (parsed && parsed.email) activeEmail = parsed.email;
            }
        } catch (_) {}
    }

    if (activeEmail) {
        document.body.classList.add('user-authenticated');
        if (!document.getElementById('auth-hide-login-style')) {
            const style = document.createElement('style');
            style.id = 'auth-hide-login-style';
            style.innerHTML = '#nav-login-btn, .nav-login-btn { display: none !important; }';
            document.head.appendChild(style);
        }
        if (logoutBtn) {
            logoutBtn.style.display = 'inline-flex';
            logoutBtn.style.backgroundColor = '#e11d48';
            logoutBtn.style.color = '#ffffff';
            logoutBtn.style.fontWeight = '800';
            logoutBtn.style.padding = '7px 16px';
            logoutBtn.style.borderRadius = '8px';
            logoutBtn.style.border = 'none';
            logoutBtn.style.cursor = 'pointer';
            logoutBtn.textContent = 'Log Out';
            logoutBtn.onclick = performStaticLogout;
        }
        ensureMobileDrawerLogout(true);
        if (userBadge) {
            window.syncHeaderAuthBadge(activeEmail, isVerifiedStaff);
        }
        loginLinks.forEach(link => {
            link.style.display = 'none';
        });
    } else {
        document.body.classList.remove('user-authenticated', 'wg-staff-mobile-clean');
        ensureMobileDrawerLogout(false);
        const existingAdminBar = document.getElementById('wg-admin-bar');
        if (existingAdminBar) existingAdminBar.remove();
        const styleEl = document.getElementById('auth-hide-login-style');
        if (styleEl) styleEl.remove();
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (userBadge) {
            userBadge.style.setProperty('display', 'none', 'important');
            userBadge.textContent = '';
        }
        loginLinks.forEach(link => {
            link.style.display = 'inline-flex';
        });
    }
});

// ============================================================================
// Staff area gate (added 2026-11-12, v58.1)
// Runs only on /staff/ pages other than the sign-in page. The page stays hidden
// until the visitor has a real Supabase session AND an active row in
// user_profiles (the same test the database uses for staff access).
//   - not signed in            -> sent to /staff/login.html
//   - signed in, not staff     -> sent to the public home page
// Browser-stored values (localStorage) are never trusted here.
// ============================================================================
(function () {
    var path = window.location.pathname || "";
    // v58.8: the Welcome Hamper admin page lives at /hamper/admin.html and is staff-only too.
    if (path.toLowerCase().indexOf("/staff/") === -1 && !/\/hamper\/admin\.html$/i.test(path)) return;
    if (/\/staff\/login\.html$/i.test(path)) return;

    var STYLE_ID = "wg-staff-gate-style";
    var decided = false;
    try {
        var style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = "html { visibility: hidden !important; }";
        (document.head || document.documentElement).appendChild(style);
    } catch (_) {}

    function reveal() {
        if (decided) return;
        decided = true;
        var s = document.getElementById(STYLE_ID);
        if (s && s.parentNode) s.parentNode.removeChild(s);
    }
    function toLogin() {
        if (decided) return;
        decided = true;
        window.location.replace("/staff/login.html?redirect=" + encodeURIComponent(path + (window.location.search || "")));
    }
    function toHome() {
        if (decided) return;
        decided = true;
        window.location.replace("/");
    }

    function applyViewerReadOnlyMode() {
        window.__WG_READ_ONLY_VIEWER__ = true;
        var main = document.querySelector("main") || document.body;
        if (main && !document.getElementById("wg-viewer-readonly-banner")) {
            var banner = document.createElement("div");
            banner.id = "wg-viewer-readonly-banner";
            banner.style.cssText = "background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:10px;padding:10px 14px;margin:12px auto 16px;max-width:1280px;font-size:16px;font-weight:700;";
            banner.textContent = "Viewer Mode (Read-Only): You can view admin pages, but making changes, approving, or saving is disabled.";
            main.insertBefore(banner, main.firstChild);
        }
        function lockControls() {
            document.querySelectorAll("main form").forEach(function (f) {
                if (!f.__wgViewerLocked) {
                    f.__wgViewerLocked = true;
                    f.addEventListener("submit", function (ev) { ev.preventDefault(); ev.stopPropagation(); }, true);
                }
            });
            document.querySelectorAll("main button, main input[type='submit']").forEach(function (btn) {
                var txt = (btn.textContent || btn.value || "").toLowerCase();
                if (/^(filter|search|reset|close|refresh|print|export)/.test(txt.trim())) return;
                if (btn.closest(".site-header, #wg-admin-bar, .site-footer")) return;
                btn.disabled = true;
                btn.style.opacity = "0.55";
                btn.style.cursor = "not-allowed";
                btn.title = "Viewer role is read-only";
            });
        }
        lockControls();
        setTimeout(lockControls, 600);
        setTimeout(lockControls, 1500);
    }

    async function verifyStaff() {
        try {
            var client = window.GeorginaStore ? window.GeorginaStore.getClient() : null;
            if (!client) return toLogin();
            var sessionRes = await client.auth.getSession();
            var user = sessionRes && sessionRes.data && sessionRes.data.session ? sessionRes.data.session.user : null;
            if (!user || !user.id) return toLogin();
            var profRes = await client.from("user_profiles").select("role, active").eq("id", user.id).maybeSingle();
            if (profRes && profRes.error) return toLogin();
            var prof = profRes ? profRes.data : null;
            var staffRoles = ["admin", "super_admin", "second_admin", "staff", "content_admin", "editorial", "sales_rep", "viewer"];
            var role = prof && prof.role ? String(prof.role).toLowerCase().trim() : "";
            if (prof && prof.active === true && staffRoles.indexOf(role) !== -1) {
                reveal();
                if (role === "viewer") applyViewerReadOnlyMode();
                return;
            }
            return toHome();
        } catch (_) {
            return toLogin();
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", verifyStaff);
    } else {
        verifyStaff();
    }
    // Fail closed: if verification has not finished in 10 seconds, do not show the page.
    setTimeout(toLogin, 10000);
})();

/* Google Analytics (GA4: G-G4G4E47KGD) for static public pages (/hamper/, /news/, /business/) */
(function () {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    var path = (window.location.pathname || "").toLowerCase();
    if (path.indexOf("/staff/") !== -1 || window.gtag) return;
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=G-G4G4E47KGD";
    (document.head || document.documentElement).appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", "G-G4G4E47KGD");
})();

/* Ask WEG lightweight widget for static public pages (/hamper/, /news/, /business/) */
(function () {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    var path = (window.location.pathname || "").toLowerCase();
    if (path.indexOf("/staff/") !== -1) return;

    function initAskWegStatic() {
        if (document.getElementById("ask-weg-static-root") || !document.body) return;
        var root = document.createElement("div");
        root.id = "ask-weg-static-root";
        root.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:9999;font-family:inherit;";
        root.innerHTML =
            '<button id="ask-weg-static-btn" type="button" aria-label="Open Ask WEG assistant" ' +
            'style="display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:9999px;border:none;background:#00008b;color:#fff;font-weight:800;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,0.22);cursor:pointer;">' +
            '&#128172; Ask WEG</button>' +
            '<div id="ask-weg-static-panel" style="display:none;width:min(360px,calc(100vw - 32px));max-height:70vh;background:#fff;border:1px solid #cbd5e1;border-radius:16px;box-shadow:0 18px 40px rgba(15,23,42,0.28);overflow:hidden;flex-direction:column;margin-top:8px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#041e30;color:#fff;">' +
            '<strong style="font-size:14px;">Ask WEG</strong>' +
            '<button id="ask-weg-static-close" type="button" aria-label="Close Ask WEG" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">&times;</button>' +
            '</div>' +
            '<div id="ask-weg-static-msgs" style="padding:12px;overflow-y:auto;flex:1;max-height:320px;font-size:13px;line-height:1.45;color:#1e293b;background:#f8fafc;">' +
            '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px;">Hi! Ask me about upcoming East Gwillimbury events, dining, deals, businesses, or the Welcome Hamper.</div>' +
            '</div>' +
            '<form id="ask-weg-static-form" style="display:flex;gap:6px;padding:10px;border-top:1px solid #e2e8f0;background:#fff;">' +
            '<input id="ask-weg-static-input" type="text" placeholder="Ask about EG events, dining, deals..." style="flex:1;min-width:0;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;" />' +
            '<button type="submit" style="padding:8px 12px;border:none;border-radius:8px;background:#00008b;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">Send</button>' +
            '</form></div>';
        document.body.appendChild(root);

        var btn = document.getElementById("ask-weg-static-btn");
        var panel = document.getElementById("ask-weg-static-panel");
        var closeBtn = document.getElementById("ask-weg-static-close");
        var form = document.getElementById("ask-weg-static-form");
        var input = document.getElementById("ask-weg-static-input");
        var msgs = document.getElementById("ask-weg-static-msgs");
        var history = [];

        function renderSafeFormatted(container, rawText) {
            container.textContent = "";
            var lines = String(rawText || "").split(/\r?\n/);
            var tokenRe = /(\[[^\]]+\]\((?:\/[^)\s]+|https?:\/\/[^)\s]+)\)|\*\*[^*]+\*\*)/g;
            lines.forEach(function (line, li) {
                if (li > 0) container.appendChild(document.createElement("br"));
                var last = 0;
                var m;
                tokenRe.lastIndex = 0;
                while ((m = tokenRe.exec(line)) !== null) {
                    if (m.index > last) container.appendChild(document.createTextNode(line.slice(last, m.index)));
                    var tok = m[0];
                    if (tok.indexOf("**") === 0 && tok.slice(-2) === "**") {
                        var st = document.createElement("strong");
                        st.textContent = tok.slice(2, -2);
                        container.appendChild(st);
                    } else {
                        var lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
                        if (lm) {
                            var href = lm[2].trim().replace(/^https?:\/\/(?:www\.)?welcomeeg\.ca(?=\/|$)/i, "") || "/";
                            var a = document.createElement("a");
                            a.textContent = lm[1];
                            a.style.cssText = "color:#00008b;font-weight:700;text-decoration:underline;";
                            if (/^\//.test(href) || /^https?:\/\//i.test(href)) {
                                a.href = href;
                                if (/^https?:\/\//i.test(href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
                                container.appendChild(a);
                            } else {
                                container.appendChild(document.createTextNode(lm[1]));
                            }
                        }
                    }
                    last = m.index + tok.length;
                }
                if (last < line.length) container.appendChild(document.createTextNode(line.slice(last)));
            });
        }

        function appendMsg(text, isUser) {
            var d = document.createElement("div");
            d.style.cssText = isUser
                ? "margin-top:8px;margin-left:24px;background:#00008b;color:#fff;border-radius:10px;padding:8px 10px;"
                : "margin-top:8px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;";
            if (isUser) d.textContent = text;
            else renderSafeFormatted(d, text);
            msgs.appendChild(d);
            msgs.scrollTop = msgs.scrollHeight;
            return d;
        }

        btn.addEventListener("click", function () {
            btn.style.display = "none";
            panel.style.display = "flex";
            input.focus();
        });
        closeBtn.addEventListener("click", function () {
            panel.style.display = "none";
            btn.style.display = "inline-flex";
        });
        form.addEventListener("submit", async function (e) {
            e.preventDefault();
            var q = (input.value || "").trim();
            if (q.length < 2) return;
            input.value = "";
            appendMsg(q, true);
            var waitEl = appendMsg("Searching East Gwillimbury...", false);
            try {
                var store = window.GeorginaStore;
                var url = (store && store.SUPABASE_URL ? store.SUPABASE_URL : "https://cyxomkhydsmttefanalx.supabase.co").replace(/\/$/, "") + "/functions/v1/discovery-chat";
                var key = store && store.SUPABASE_ANON_KEY ? store.SUPABASE_ANON_KEY : "";
                var resp = await fetch(url, {
                    method: "POST",
                    headers: Object.assign({ "Content-Type": "application/json" }, key ? { apikey: key, Authorization: "Bearer " + key } : {}),
                    body: JSON.stringify({ message: q, history: history.slice(-6), context: { page_url: window.location.pathname } })
                });
                var data = await resp.json().catch(function () { return {}; });
                if (!resp.ok || !data.answer) throw new Error(data.error || "Unavailable");
                renderSafeFormatted(waitEl, data.answer);
                history.push({ role: "user", content: q }, { role: "assistant", content: data.answer });
            } catch (_) {
                waitEl.textContent = "Ask WEG is temporarily unavailable. Browse /events, /dining, /sales, or /directory.";
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initAskWegStatic);
    } else {
        initAskWegStatic();
    }
})();

// Admin Help Guide Magnifier Modal (shared across /staff/*.html)
(function initAdminBeginnerGuideModal() {
    function setup() {
        var guides = document.querySelectorAll(".wg-admin-guide");
        if (!guides || !guides.length) return;

        // Relocate Help Guides to directly above the footer and leave an auto-scroll bookmark link where indicated
        var firstGuide = guides[0];
        var bottomSection = document.getElementById("beginners-guides");
        if (firstGuide && (!bottomSection || !bottomSection.contains(firstGuide))) {
            if (!document.querySelector(".wg-guide-bookmark-link") && firstGuide.parentNode) {
                var bmWrap = document.createElement("div");
                bmWrap.className = "wg-guide-bookmark-wrap";
                var bmLink = document.createElement("a");
                bmLink.href = "#beginners-guides";
                bmLink.className = "wg-guide-bookmark-link";
                var guideLabel = guides.length > 1
                    ? "\uD83D\uDCD6 Beginner\u2019s Guides (" + guides.length + ") \u2193"
                    : "\uD83D\uDCD6 " + ((firstGuide.querySelector("summary") ? firstGuide.querySelector("summary").textContent : "Beginner\u2019s Guide") || "").replace(/Click to (hide|show|expand)/i, "").trim() + " \u2193";
                bmLink.textContent = guideLabel;
                bmWrap.appendChild(bmLink);
                firstGuide.parentNode.insertBefore(bmWrap, firstGuide);
            }
            if (!bottomSection) {
                bottomSection = document.createElement("section");
                bottomSection.id = "beginners-guides";
                bottomSection.className = "wg-beginners-guides-bottom";
                var heading = document.createElement("h3");
                heading.className = "wg-beginners-guides-heading";
                heading.textContent = guides.length > 1 ? "\uD83D\uDCD6 Beginner\u2019s Guides" : "\uD83D\uDCD6 Beginner\u2019s Guide";
                bottomSection.appendChild(heading);
                var mainEl = document.querySelector("main");
                var footerEl = document.querySelector("footer.site-footer");
                if (mainEl) {
                    mainEl.appendChild(bottomSection);
                } else if (footerEl && footerEl.parentNode) {
                    footerEl.parentNode.insertBefore(bottomSection, footerEl);
                } else {
                    document.body.appendChild(bottomSection);
                }
            }
            Array.prototype.forEach.call(guides, function (g) {
                bottomSection.appendChild(g);
            });
        }

        Array.prototype.forEach.call(document.querySelectorAll(".wg-guide-bookmark-link"), function (link) {
            if (link.dataset.wgScrollBound) return;
            link.dataset.wgScrollBound = "1";
            link.addEventListener("click", function (e) {
                var target = document.getElementById("beginners-guides");
                if (target) {
                    e.preventDefault();
                    target.scrollIntoView({ behavior: "smooth", block: "start" });
                }
            });
        });

        var backdrop = document.createElement("div");
        backdrop.className = "wg-guide-modal-backdrop";
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");
        backdrop.setAttribute("aria-labelledby", "wg-guide-modal-title");

        var closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "wg-guide-modal-close";
        closeBtn.setAttribute("aria-label", "Close Help Guide");
        closeBtn.title = "Close (Esc)";
        closeBtn.innerHTML = "&times;";

        var card = document.createElement("div");
        card.className = "wg-guide-modal-card";

        var titleEl = document.createElement("h2");
        titleEl.id = "wg-guide-modal-title";
        titleEl.className = "wg-guide-modal-title";

        var bodyEl = document.createElement("div");
        bodyEl.className = "wg-guide-modal-body";

        card.appendChild(titleEl);
        card.appendChild(bodyEl);
        backdrop.appendChild(closeBtn);
        backdrop.appendChild(card);
        document.body.appendChild(backdrop);

        function closeModal() {
            backdrop.classList.remove("is-open");
            bodyEl.innerHTML = "";
        }

        function openGuideModal(titleText, guideEl) {
            titleEl.textContent = titleText || "Help Guide";
            bodyEl.innerHTML = "";
            Array.prototype.forEach.call(guideEl.children, function (child) {
                if (child.tagName && child.tagName.toLowerCase() === "summary") return;
                var clone = child.cloneNode(true);
                clone.style.display = "";
                bodyEl.appendChild(clone);
            });
            backdrop.classList.add("is-open");
            closeBtn.focus();
        }

        closeBtn.addEventListener("click", closeModal);
        backdrop.addEventListener("click", function (e) {
            if (!card.contains(e.target)) closeModal();
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && backdrop.classList.contains("is-open")) {
                closeModal();
            }
        });

        Array.prototype.forEach.call(guides, function (guide) {
            if (guide.dataset.wgGuideModalInit) return;
            guide.dataset.wgGuideModalInit = "1";
            guide.removeAttribute("open");

            var summary = guide.querySelector("summary");
            if (!summary) return;

            Array.prototype.forEach.call(summary.querySelectorAll("span"), function (sp) {
                if (/click to (hide|show|expand)/i.test(sp.textContent || "")) {
                    sp.remove();
                }
            });

            var titleText = (summary.textContent || "").trim();
            guide.style.cursor = "pointer";
            guide.addEventListener("click", function (e) {
                e.preventDefault();
                openGuideModal(titleText, guide);
            });

            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "wg-guide-magnifier-btn";
            btn.setAttribute("aria-label", "Open " + titleText);
            btn.title = "Open Help Guide";
            btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
            btn.addEventListener("click", function (e) {
                e.preventDefault();
                e.stopPropagation();
                openGuideModal(titleText, guide);
            });
            summary.appendChild(btn);
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setup);
    } else {
        setup();
    }
})();
