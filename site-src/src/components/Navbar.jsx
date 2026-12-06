// LOCKED: Main header navigation menu (desktop, tablet, and mobile — all viewports) is locked.
// Allow NO further changes to links, auth controls, or layout unless explicitly requested.
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import {
  resolveUserRole,
  ROLES,
  canAccessStaffTools,
  canAccessAdminTools,
  canAccessRedemption,
  canAccessWallet,
  canAccessSubmit,
  getRoleDisplay,
  getRoleHome,
} from '../utils/roleAccess';
import { staffMenuFor, isStaticStaffHref } from '../utils/staffMenu';
import { 
  ChevronDown, 
  ChevronRight, 
  X, 
  Menu, 
  Gift, 
  Mail, 
  Calendar, 
  Tag, 
  UserPlus, 
  ExternalLink,
  User,
  Shield,
  CheckCircle2,
  EyeOff,
  RefreshCw,
  QrCode,
  HelpCircle,
  Sparkles,
  ArrowRight,
  LogIn,
  Utensils,
  Sun,
  Newspaper,
  Cloud,
  Store,
} from 'lucide-react';

const safeGetItem = (key) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      return window.localStorage.getItem(key);
    }
    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
      return localStorage.getItem(key);
    }
  } catch (_) {}
  return null;
};

export const KNOWN_ADMIN_EMAILS = [
  'cheerfulweb@gmail.com',
  'stillcheerful@gmail.com',
  'admin@welcomeeg.ca',
  'info@welcomeeg.ca',
  'editorial@welcomeeg.ca',
  'support@welcomeeg.ca'
];

export const checkIsAdminEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  if (KNOWN_ADMIN_EMAILS.includes(clean)) return true;
  if (clean.endsWith('@welcomeeg.ca')) return true;
  if (clean.startsWith('stillcheerful+') && clean.includes('admin')) return true;
  return false;
};

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedParent, setExpandedParent] = useState(null);
  const [expandedAdminGroup, setExpandedAdminGroup] = useState(null);
  const [session, setSession] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [joinMenuOpen, setJoinMenuOpen] = useState(false);
  const [newsMenuOpen, setNewsMenuOpen] = useState(false);
  const [hamperMenuOpen, setHamperMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [portalRole, setPortalRole] = useState(() => safeGetItem('wg_user_role'));
  const [walletEmail, setWalletEmail] = useState(() => safeGetItem('wg_wallet_email') || '');

  const location = useLocation();
  const navigate = useNavigate();

  // Active secondary tab on desktop based on current route or user selection
  const [activeSecondarySection, setActiveSecondarySection] = useState(null);

  // Automatically sync active secondary bar with current route
  useEffect(() => {
    const p = location.pathname;
    if (p.startsWith('/news') || p.startsWith('/newsletter') || p.startsWith('/subscribe')) {
      setActiveSecondarySection('news');
      setExpandedParent('news');
    } else if (p.startsWith('/directory') || p.startsWith('/offers')) {
      setActiveSecondarySection('directory');
      setExpandedParent('directory');
    } else if (p.startsWith('/events') || p.startsWith('/calendar')) {
      setActiveSecondarySection('events');
      setExpandedParent('events');
    } else if (p.startsWith('/dining')) {
      setActiveSecondarySection('dining');
      setExpandedParent('dining');
    } else if (p.startsWith('/sales')) {
      setActiveSecondarySection('sales');
      setExpandedParent('sales');
    } else if (p.startsWith('/register') || p.startsWith('/signup') || p.startsWith('/join')) {
      setActiveSecondarySection('join');
      setExpandedParent('join');
    } else {
      // Default to hamper options or null on home
      setActiveSecondarySection(null);
    }
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    setJoinMenuOpen(false);
    setMoreMenuOpen(false);

    try {
      setWalletEmail(safeGetItem('wg_wallet_email') || '');
      setPortalRole(safeGetItem('wg_user_role') || null);
    } catch {
      // ignore
    }
  }, [location.pathname]);

  // Sync role and email across browser storage events
  useEffect(() => {
    const syncStorage = () => {
      try {
        setWalletEmail(safeGetItem('wg_wallet_email') || '');
        setPortalRole(safeGetItem('wg_user_role') || null);
      } catch (_) {}
    };
    window.addEventListener('storage', syncStorage);
    return () => window.removeEventListener('storage', syncStorage);
  }, []);

  // Mobile drawer: lock background scroll while open and allow Escape to close
  useEffect(() => {
    if (!mobileMenuOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  // Track authentication state & user role
  useEffect(() => {
    let mounted = true;

    async function checkAuth() {
      try {
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(currentSession);

        if (currentSession?.user) {
          const { data: profile } = await supabase
            .from('user_profiles')
            .select('role')
            .eq('id', currentSession.user.id)
            .maybeSingle();

          if (mounted && profile) {
            setUserRole(profile.role);
          }
        }
      } catch (err) {
        console.error('Navbar auth check error:', err);
      }
    }

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      if (newSession?.user) {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('role')
          .eq('id', newSession.user.id)
          .maybeSingle();

        if (mounted && profile) {
          setUserRole(profile.role);
        }
      } else {
        setUserRole(null);
      }
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Logout notice:', err);
    }
    setSession(null);
    setUserRole(null);
    setPortalRole(null);
    setWalletEmail('');
    setAccountMenuOpen(false);
    setExpandedAdminGroup(null);
    try {
      localStorage.removeItem('wg_wallet_email');
      localStorage.removeItem('wg_user_email');
      localStorage.removeItem('wg_user_role');
      localStorage.removeItem('gd_auth_user');
    } catch {
      // ignore
    }
    navigate('/');
  };


  const isActive = (path) => location.pathname === path;

  // Header State Logic: Canonical 10-Role Architecture
  let fallbackEmail = '';
  if (typeof window !== 'undefined') {
    fallbackEmail = safeGetItem('wg_wallet_email') || safeGetItem('wg_user_email') || '';
    if (!fallbackEmail) {
      try {
        const gd = JSON.parse(safeGetItem('gd_auth_user') || '{}');
        if (gd && gd.email) fallbackEmail = gd.email;
      } catch (_) {}
    }
  }
  const hasVerifiedSession = Boolean(session?.user?.email);
  const loginEmail = session?.user?.email || walletEmail || fallbackEmail || '';
  const currentRole = resolveUserRole(loginEmail, userRole, portalRole, hasVerifiedSession);
  const isLoggedOut = currentRole === ROLES.GUEST;
  const roleDisplay = getRoleDisplay(currentRole);
  const roleHome = getRoleHome(currentRole);

  const isStaff = canAccessStaffTools(currentRole); // Editorial, Admin, Super Admin
  const isSysAdmin = canAccessAdminTools(currentRole); // Admin, Super Admin
  const isMerchant = canAccessRedemption(currentRole); // Merchant, Merchant Staff, Admin, Super Admin
  const isResident = canAccessWallet(currentRole); // Resident, Admin, Super Admin
  const isSubmitter = canAccessSubmit(currentRole); // Submitter, Vendor, Editorial, Admin, Super Admin

  const getRoleInfo = () => {
    if (isLoggedOut) return null;
    return {
      label: roleDisplay.label,
      shortLabel: roleDisplay.shortLabel,
      badgeClass: roleDisplay.badgeClass,
      dotClass: roleDisplay.dotClass,
      link: roleHome,
      linkText: `${roleDisplay.shortLabel} Portal`,
    };
  };

  const roleInfo = getRoleInfo();

  const toggleParent = (section) => {
    setExpandedParent(expandedParent === section ? null : section);
  };

  return (
    <header className="sticky top-0 z-50 w-full">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[9999] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-lake-900 focus:text-white focus:font-bold focus:shadow-lg">Skip to main content</a>
      {/* Soft Launch Announcement Ticker (accessible CSS replacement for legacy <marquee>) */}
      <div className="w-full max-w-full bg-lake-950 text-sun-200 overflow-hidden py-1.5 select-none flex items-center min-h-[28px]" role="region" aria-label="Site announcement">
        <div className="wg-ticker">
          <span className="wg-ticker-track text-[14px] font-bold text-sun-200 leading-tight tracking-wide">
            Announcing the SOFT LAUNCH of WelcomeEG.ca. You are invited to create an account and publish your events, dining offers and local business sales, but be aware that during this time some features may change, be added or deleted. Please use the Bug Report to let us know of any errors or improvements you would like to see.
          </span>
        </div>
      </div>

      <nav className="bg-white/95 backdrop-blur border-b-4 border-coral-500 shadow-[0_8px_24px_-16px_rgba(8,43,69,0.35)] transition-all">
      {/* ========================================================================= */}
      {/* 1. PRIMARY TOP NAVIGATION BAR */}
      {/* Simplified: Image Logo • Community Newsletter • Welcome Hamper • Events • Sales • Join */}
      {/* ========================================================================= */}
      <div className="max-w-[1440px] w-full mx-auto flex items-center justify-between py-2.5 px-4 md:px-6 lg:px-6 xl:px-10 2xl:px-12 gap-2">
        <div className="flex flex-1 min-[1025px]:flex-initial items-center gap-3 md:gap-4 lg:gap-4 xl:gap-6 min-w-0">
          {/* Brand Image Logo Only (+25% size on welcomeeg.ca) */}
          <Link 
            to="/" 
            className="flex items-center min-w-0 max-w-full shrink min-[1025px]:shrink-0 overflow-hidden"
          >
            <img
              src="/welcomeeg-logo-header.png"
              alt="Welcome East Gwillimbury"
              className="h-auto max-h-[46px] sm:max-h-[55px] md:h-[70px] max-w-full w-auto object-contain"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
          </Link>

          {/* Left-Aligned Links Directly Beside Logo on Desktop (>= 1025px): Events • Dining • Sales • More */}
          <div className="hidden min-[1025px]:flex items-center gap-1 xl:gap-1.5 text-[19px] font-bold text-lake-900 whitespace-nowrap">
            <Link
              to="/events"
              className={`px-3 xl:px-3.5 py-2.5 rounded-full transition-colors hover:bg-lake-50 whitespace-nowrap ${
                location.pathname === '/events'
                  ? 'bg-lake-800 text-white hover:bg-lake-800'
                  : 'text-lake-900'
              }`}
            >
              Events
            </Link>

            <Link
              to="/dining"
              className={`px-3 xl:px-3.5 py-2.5 rounded-full transition-colors hover:bg-lake-50 whitespace-nowrap ${
                location.pathname.startsWith('/dining')
                  ? 'bg-lake-800 text-white hover:bg-lake-800'
                  : 'text-lake-900'
              }`}
            >
              Dining
            </Link>

            <Link
              to="/sales"
              className={`px-3 xl:px-3.5 py-2.5 rounded-full transition-colors hover:bg-lake-50 whitespace-nowrap ${
                location.pathname.startsWith('/sales')
                  ? 'bg-lake-800 text-white hover:bg-lake-800'
                  : 'text-lake-900'
              }`}
            >
              Sales
            </Link>

            {/* More Dropdown: Parent of Businesses, Weather, Hamper (with child links), and News (with child links) */}
            <div
              className="relative"
              onMouseEnter={() => setMoreMenuOpen(true)}
              onMouseLeave={() => setMoreMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                className={`transition-colors hover:bg-lake-50 inline-flex items-center gap-1 cursor-pointer border-0 px-3 xl:px-3.5 py-2.5 rounded-full font-bold text-[19px] ${
                  location.pathname.startsWith('/directory') ||
                  location.pathname.startsWith('/businesses') ||
                  location.pathname.startsWith('/offers') ||
                  location.pathname.startsWith('/weather') ||
                  location.pathname.startsWith('/hamper') ||
                  location.pathname === '/wallet' ||
                  location.pathname === '/claim' ||
                  location.pathname === '/verify' ||
                  location.pathname.startsWith('/news') ||
                  location.pathname.startsWith('/press') ||
                  location.pathname === '/subscribe' ||
                  location.pathname === '/newsletter'
                    ? 'bg-lake-800 text-white hover:bg-lake-800'
                    : 'text-lake-900'
                }`}
              >
                <span>More</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreMenuOpen ? 'rotate-180 text-coral-600' : 'text-lake-400'}`} />
              </button>

              {moreMenuOpen && (
                <div className="absolute left-0 top-full pt-1.5 w-[540px] max-w-[90vw] z-50 animate-fadeIn before:absolute before:-top-3 before:left-0 before:w-full before:h-3">
                  <div className="wg-more-dropdown-menu bg-white rounded-2xl shadow-2xl border border-gray-200 p-4 grid grid-cols-2 gap-4 whitespace-normal">
                    {/* Left Column: Businesses, Weather & News */}
                    <div className="space-y-1.5">
                      <Link
                        to="/directory"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <Store className="w-4 h-4 text-coral-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-[#00008b] group-hover:underline">
                            Businesses Directory &rarr;
                          </span>
                          <span className="text-xs text-gray-500 font-medium">
                            Browse 445+ verified local businesses
                          </span>
                        </div>
                      </Link>

                      <Link
                        to="/offers"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <Tag className="w-4 h-4 text-coral-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                            All Local Offers &amp; Perks &rarr;
                          </span>
                          <span className="text-xs text-gray-500 font-medium">
                            Partner discounts &amp; welcome perks
                          </span>
                        </div>
                      </Link>

                      <Link
                        to="/weather"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <Sun className="w-4 h-4 text-sun-500 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                            7-Day Community Weather &rarr;
                          </span>
                          <span className="text-xs text-gray-500 font-medium">
                            Local forecast across East Gwillimbury
                          </span>
                        </div>
                      </Link>

                      <div className="border-t border-gray-100 my-1.5" />
                      <p className="px-2.5 pt-1 text-xs font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                        <Newspaper className="w-3.5 h-3.5 text-coral-600" aria-hidden="true" />
                        <span>News &amp; Newsletter</span>
                      </p>

                      <a
                        href="/news/newsroom.html"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col px-2.5 py-1.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-[#00008b] group-hover:underline">
                          Community Newsroom &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          90-day local news &amp; town notices
                        </span>
                      </a>

                      <Link
                        to="/press"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col px-2.5 py-1.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Press Releases &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Verified local business citations &amp; pressroom
                        </span>
                      </Link>

                      <Link
                        to="/subscribe"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col px-2.5 py-1.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Subscribe to Newsletter &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Twice-weekly Monday &amp; Thursday editions
                        </span>
                      </Link>

                      <Link
                        to="/newsletter"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col px-2.5 py-1.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Past Editions &amp; Archives &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Read previous community issues
                        </span>
                      </Link>
                    </div>

                    {/* Right Column: Hamper & Advertising */}
                    <div className="space-y-1.5 border-l border-gray-100 pl-4">
                      <p className="px-2.5 pt-1 text-xs font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-coral-600" aria-hidden="true" />
                        <span>Welcome Hamper</span>
                      </p>

                      <a
                        href="/hamper/"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-[#00008b] group-hover:underline">
                          The Welcome Hamper &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          New resident program &amp; application
                        </span>
                      </a>

                      <a
                        href="/hamper/wallet.html"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Resident Digital Wallet &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          View coupons, QR codes &amp; 6-digit codes
                        </span>
                      </a>

                      <a
                        href="/hamper/redeem.html"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Redemptions &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Redeem Welcome Hamper coupon codes
                        </span>
                      </a>

                      <a
                        href="/hamper/apply.html"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Business Hamper Application &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Submit your business info &amp; newcomer offer
                        </span>
                      </a>

                      <div className="border-t border-gray-100 my-1.5" />

                      <Link
                        to="/advertise"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Advertise here &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Sponsor Quick Search &amp; Photo Gallery on Welcome East Gwillimbury
                        </span>
                      </Link>

                      <Link
                        to="/claim-benefits"
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex flex-col p-2.5 rounded-xl hover:bg-blue-50 transition-colors group"
                      >
                        <span className="text-xs font-black text-gray-800 group-hover:text-[#00008b] group-hover:underline">
                          Claim Your Business &amp; Free Reports &rarr;
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Free weekly &amp; monthly local visibility reports
                        </span>
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* DESKTOP RIGHT CONTROLS (>= 1025px): RIGHT-ALIGNED LOGIN BUTTON + ACCOUNT  */}
        {/* ========================================================================= */}
        <div className="hidden min-[1025px]:flex items-center gap-2 xl:gap-3 shrink-0">
          <Link
            to="/subscribe"
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-coral-600 hover:bg-sun-400 text-white hover:text-lake-950 font-black text-xs uppercase tracking-wider shadow-pop-sm hover:-translate-y-0.5 transition-[transform,background-color,color] focus-ring-dark"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span className="hidden 2xl:inline">Get the Newsletter</span>
            <span className="2xl:hidden">Newsletter</span>
          </Link>
          {isLoggedOut && (
            <Link
              to="/login"
              className="inline-flex items-center min-h-[44px] border-2 border-lake-800 text-lake-900 hover:bg-lake-800 hover:text-white font-black text-xs uppercase tracking-wider px-4 rounded-full transition-colors"
            >
              Login
            </Link>
          )}

          {!isLoggedOut && loginEmail && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50/90 hover:bg-blue-100/90 border border-blue-200 text-[#00008b] text-xs font-bold transition-all shadow-xs cursor-pointer"
                  title={isStaff ? "Staff Operations & Account Menu" : "Account Menu"}
                >
                  <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="font-black text-[#00008b] max-w-[120px] truncate">{isStaff ? roleDisplay.shortLabel : 'My Account'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-blue-700 shrink-0 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {accountMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setAccountMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 py-3 z-40 text-left animate-in fade-in zoom-in-95">
                    {/* Account Header */}
                    <div className="px-4 pb-3 border-b border-slate-100">
                      <p className="text-xs font-black uppercase text-slate-400 tracking-wider">Signed In Account</p>
                      <p className="text-xs font-black text-slate-900 truncate mt-0.5" title={loginEmail}>{loginEmail}</p>
                      <div className="mt-2">
                        <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${roleInfo.badgeClass}`}>
                          {roleInfo.label}
                        </span>
                      </div>
                    </div>

                    {/* Member Portal Shortcuts for non-staff roles */}
                    {!isStaff && (
                      <div className="p-2 space-y-1 text-xs font-bold border-b border-slate-100">
                        <Link
                          to="/my-submissions"
                          onClick={() => setAccountMenuOpen(false)}
                          className="w-full flex items-center justify-between p-2 rounded-xl bg-blue-50 text-[#00008b] hover:bg-blue-100 transition-colors"
                        >
                          <span>My Submissions</span>
                          <span className="text-[#00008b]">&rsaquo;</span>
                        </Link>
                        {userRole && (
                          <a
                            href="/staff/admin-approvals.html"
                            className="w-full flex items-center justify-between p-2 rounded-xl bg-blue-50 text-[#00008b] hover:bg-blue-100 transition-colors"
                          >
                            <span>Staff Approvals</span>
                            <span className="text-[#00008b]">&rsaquo;</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* General Portal Hub & Session Controls */}
                    <div className="px-4 pt-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to="/login"
                          onClick={() => setAccountMenuOpen(false)}
                          className="text-xs font-bold text-slate-500 hover:text-slate-900"
                        >
                          Switch Account
                        </Link>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="text-xs font-black text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          Log Out
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

          </div>
        )}
        </div>

        {/* TABLET & MOBILE RIGHT CONTROLS (<= 1024px): HAMBURGER TOGGLE (Log Out lives first inside the hamburger drawer) */}
        <div className="flex min-[1025px]:hidden items-center justify-end gap-2 shrink-0">
          <Link
            to="/subscribe"
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-coral-600 hover:bg-sun-400 text-white hover:text-lake-950 font-black text-xs uppercase tracking-wider transition-colors focus-ring-dark"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>Subscribe</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="wg-hamburger-tick w-12 h-12 inline-flex items-center justify-center rounded-full text-white bg-lake-800 hover:bg-lake-700 transition-colors cursor-pointer shrink-0"
            aria-label="Open Navigation Drawer"
          >
            <Menu className="w-[26px] h-[26px]" strokeWidth={2.4} />
          </button>
        </div>
      </div>



      {/* ========================================================================= */}
      {/* 3. TABLET & MOBILE SLIDE-OUT DRAWER (SLIDES FROM RIGHT EDGE ON <= 1024px) */}
      {/* ========================================================================= */}
      {/* Rendered into <body> via a portal so no page overlay / sticky stacking context can sit on top of it */}
      {mobileMenuOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] min-[1025px]:hidden">
          {/* Dark Backdrop */}
          <div
            className="fixed inset-0 z-0 bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer Panel on Right */}
          <div className="fixed inset-y-0 right-0 w-80 max-w-[85vw] bg-white shadow-2xl flex flex-col overflow-y-auto overscroll-contain animate-in slide-in-from-right duration-300 z-10">
            {/* Drawer Header */}
            <div>
              <div className="p-4 border-b-4 border-coral-500 flex items-center justify-between bg-lake-50">
                <Link to="/" onClick={() => setMobileMenuOpen(false)} className="inline-block hover:opacity-90 transition-opacity">
                  <img
                    src="/welcomeeg-logo-header.png"
                    alt="Welcome East Gwillimbury"
                    className="h-[50px] w-auto"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.style.display = 'none';
                    }}
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-11 h-11 inline-flex items-center justify-center text-lake-900 rounded-full bg-white border border-lake-200 hover:bg-lake-100 cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* FIRST LINK IN MENU STACK: Log Out (top row, first position when signed in) or Login */}
              <div className="px-4 pt-4 pb-2">
                {(!isLoggedOut || session || walletEmail) ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleLogout();
                      }}
                      className="block w-full text-center min-h-[44px] p-3 rounded-xl font-black text-base uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition-colors cursor-pointer"
                    >
                      Log Out
                    </button>
                    {!isStaff && loginEmail && roleInfo && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider border ${roleInfo.badgeClass}`}>
                            {roleInfo.label}
                          </span>
                        </div>
                        <p className="text-slate-900 font-extrabold truncate text-xs">✓ {loginEmail}</p>
                        <div className="pt-0.5 flex flex-col gap-1">
                          <Link
                            to="/my-submissions"
                            onClick={() => setMobileMenuOpen(false)}
                            className="text-xs font-black text-[#00008b] underline"
                          >
                            My Submissions &rarr;
                          </Link>
                          {isStaff && (
                            <a
                              href="/staff/admin-approvals.html"
                              onClick={() => setMobileMenuOpen(false)}
                              className="text-xs font-black text-[#00008b] underline"
                            >
                              Staff Approvals &rarr;
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block w-full text-center min-h-[44px] p-3.5 rounded-full font-black text-sm uppercase tracking-wider bg-lake-800 text-white hover:bg-lake-700 transition-colors"
                  >
                    Login
                  </Link>
                )}
              </div>

              {/* Submit link, shown to everyone (signed in or not) */}
              <div className="px-4 pb-2">
                <Link
                  to="/my-submissions"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-4 min-h-[48px] rounded-2xl bg-coral-600 hover:bg-coral-700 text-white font-black text-sm transition-colors"
                >
                  <Store className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Submit an event, sale or dining special</span>
                </Link>
              </div>

              {/* Staff & Admin Menu (collapsed into hamburger drawer on mobile & tablet <= 1024px) */}
              {!isLoggedOut && isStaff && (
                <div className="px-4 py-2 border-t border-b border-slate-200 bg-slate-50/70">
                  <div className="px-2 py-1.5 text-base font-black uppercase tracking-wider text-[#0b3b5c]">
                    Admin &amp; Staff Menu
                  </div>
                  <div className="divide-y divide-slate-200">
                    {staffMenuFor(currentRole).map((group) => (
                      <details key={group.title} className="group">
                        <summary className="list-none cursor-pointer flex items-center justify-between min-h-[44px] px-2 py-2 text-base font-black uppercase tracking-wide text-blue-950 select-none">
                          <span>{group.title}</span>
                          <ChevronDown className="w-4 h-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <div className="pb-2 space-y-1">
                          {(group.items || []).map((item) => (
                            isStaticStaffHref(item.href) ? (
                              <a
                                key={item.href}
                                href={item.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-base font-bold text-gray-800 hover:bg-blue-50 hover:text-[#00008b] transition-colors"
                              >
                                {item.label}
                              </a>
                            ) : (
                              <Link
                                key={item.href}
                                to={item.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-base font-bold text-gray-800 hover:bg-blue-50 hover:text-[#00008b] transition-colors"
                              >
                                {item.label}
                              </Link>
                            )
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              )}

              {/* Navigation Menu Stack */}
              <div className="p-4 space-y-2 text-sm font-bold border-b border-gray-100">
                <Link
                  to="/events"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 min-h-[48px] rounded-2xl text-base transition-colors ${
                    location.pathname === '/events'
                      ? 'bg-lake-800 text-white font-black [&>svg]:text-sun-300'
                      : 'hover:bg-lake-50 text-lake-950'
                  }`}
                >
                  <Calendar className="w-5 h-5 text-coral-600" aria-hidden="true" />
                  <span>Events</span>
                </Link>

                <Link
                  to="/dining"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 min-h-[48px] rounded-2xl text-base transition-colors ${
                    location.pathname.startsWith('/dining')
                      ? 'bg-lake-800 text-white font-black [&>svg]:text-sun-300'
                      : 'hover:bg-lake-50 text-lake-950'
                  }`}
                >
                  <Utensils className="w-5 h-5 text-coral-600" aria-hidden="true" />
                  <span>Dining</span>
                </Link>

                <Link
                  to="/sales"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 min-h-[48px] rounded-2xl text-base transition-colors ${
                    location.pathname.startsWith('/sales')
                      ? 'bg-lake-800 text-white font-black [&>svg]:text-sun-300'
                      : 'hover:bg-lake-50 text-lake-950'
                  }`}
                >
                  <Tag className="w-5 h-5 text-coral-600" aria-hidden="true" />
                  <span>Sales</span>
                </Link>

                <Link
                  to="/directory"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 min-h-[48px] rounded-2xl text-base transition-colors ${
                    location.pathname.startsWith('/directory')
                      ? 'bg-lake-800 text-white font-black [&>svg]:text-sun-300'
                      : 'hover:bg-lake-50 text-lake-950'
                  }`}
                >
                  <Store className="w-5 h-5 text-coral-600" aria-hidden="true" />
                  <span>Businesses</span>
                </Link>

                <Link
                  to="/weather"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 min-h-[48px] rounded-2xl text-base transition-colors ${
                    location.pathname.startsWith('/weather')
                      ? 'bg-lake-800 text-white font-black [&>svg]:text-sun-300'
                      : 'hover:bg-lake-50 text-lake-950'
                  }`}
                >
                  <Sun className="w-4 h-4 text-amber-500" />
                  <span>Weather</span>
                </Link>

                <div className="pt-1">
                  <div className="w-full flex items-center justify-between px-3 min-h-[44px] rounded-2xl text-base text-lake-950 font-black">
                    <span className="flex items-center gap-3">
                      <Gift className="w-5 h-5 text-coral-600" aria-hidden="true" />
                      <span>Hamper</span>
                    </span>
                  </div>
                  <div className="pl-5 pt-1 pb-2 space-y-1">
                    <a
                      href="/hamper/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-[#00008b] font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; The Welcome Hamper
                    </a>
                    <a
                      href="/hamper/wallet.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-800 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Resident Digital Wallet
                    </a>
                    <a
                      href="/hamper/redeem.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-800 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Redemptions
                    </a>
                    <a
                      href="/hamper/apply.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-800 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Business Hamper Application
                    </a>
                    <Link
                      to="/advertise"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-800 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Advertise here
                    </Link>
                  </div>
                </div>

                <div className="pt-1">
                  <div className="w-full flex items-center justify-between px-3 min-h-[44px] rounded-2xl text-base text-lake-950 font-black">
                    <span className="flex items-center gap-3">
                      <Newspaper className="w-5 h-5 text-coral-600" aria-hidden="true" />
                      <span>News</span>
                    </span>
                  </div>
                  <div className="pl-5 pt-1 pb-2 space-y-1">
                    <a
                      href="/news/newsroom.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-800 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Community Newsroom
                    </a>
                    <Link
                      to="/press"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-800 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Press Releases
                    </Link>
                    <Link
                      to="/subscribe"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-[#00008b] font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Subscribe to Newsletter
                    </Link>
                    <Link
                      to="/newsletter"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-[16px] leading-snug text-gray-700 font-bold hover:bg-lake-50 active:bg-lake-100"
                    >
                      &bull; Past Editions &amp; Archives
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================================= */}
      {/* 2. ADMIN OPERATIONS BAR (ROW 2 BELOW MAIN NAV — VISIBLE ONLY WHEN STAFF)  */}
      {/* ========================================================================= */}
      {!isLoggedOut && isStaff && (
        <div
          aria-label="Staff operations"
          className="hidden min-[1025px]:block relative bg-[#0b3b5c] text-white border-t border-white/15"
        >
          {expandedAdminGroup && (
            <div className="fixed inset-0 z-30" onClick={() => setExpandedAdminGroup(null)} />
          )}

          {/* Mobile & Tablet (<= 1024px): Single clean centered Admin Menu trigger (Log Out lives first in hamburger menu) */}
          <div className="flex min-[1025px]:hidden items-center justify-center gap-1.5 w-full max-w-full px-3 py-1.5 min-h-[48px]">
            <button
              type="button"
              onClick={() => setExpandedAdminGroup(expandedAdminGroup === '__mobile_all__' ? null : '__mobile_all__')}
              aria-expanded={expandedAdminGroup === '__mobile_all__'}
              className={`relative z-40 inline-flex items-center justify-center gap-1 min-h-[44px] px-4 py-1.5 rounded-full text-base font-bold transition-colors whitespace-nowrap cursor-pointer ${
                expandedAdminGroup === '__mobile_all__'
                  ? 'bg-white text-[#0b3b5c]'
                  : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              <span>Admin Menu</span>
              <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${expandedAdminGroup === '__mobile_all__' ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Desktop (>= 1025px): Full horizontal admin group bar */}
          <div className="hidden min-[1025px]:flex max-w-[1440px] w-full mx-auto px-3 md:px-6 lg:px-6 xl:px-10 2xl:px-12 py-1.5 items-center justify-center gap-1.5 min-h-[44px]">
            {staffMenuFor(currentRole).map((group) => {
              const isGroupOpen = expandedAdminGroup === group.title;
              return (
                <div key={group.title} className="relative shrink-0 z-40">
                  <button
                    type="button"
                    onClick={() => setExpandedAdminGroup(isGroupOpen ? null : group.title)}
                    aria-expanded={isGroupOpen}
                    className={`inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 rounded-full text-base font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isGroupOpen
                        ? 'bg-white text-[#0b3b5c]'
                        : 'text-white/95 hover:bg-white/15'
                    }`}
                  >
                    <span>{group.title}</span>
                    <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isGroupOpen ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {expandedAdminGroup === '__mobile_all__' && (
            <div className="relative z-40 min-[1025px]:hidden bg-white text-slate-900 border-t border-slate-200 shadow-xl max-h-[70vh] overflow-y-auto">
              <div className="w-full px-4 py-3 space-y-4">
                {staffMenuFor(currentRole).map((group) => (
                  <div key={group.title} className="space-y-1.5">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500 px-1">{group.title}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(group.items || []).map((item) => (
                        isStaticStaffHref(item.href) ? (
                          <a
                            key={item.href}
                            href={item.href}
                            onClick={() => setExpandedAdminGroup(null)}
                            className="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl text-base font-bold text-gray-800 hover:bg-blue-50 hover:text-[#00008b] border border-slate-100 transition-colors"
                          >
                            {item.label}
                          </a>
                        ) : (
                          <Link
                            key={item.href}
                            to={item.href}
                            onClick={() => setExpandedAdminGroup(null)}
                            className="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl text-base font-bold text-gray-800 hover:bg-blue-50 hover:text-[#00008b] border border-slate-100 transition-colors"
                          >
                            {item.label}
                          </Link>
                        )
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {expandedAdminGroup && expandedAdminGroup !== '__mobile_all__' && (
            <div className="relative z-40 hidden min-[1025px]:block bg-white text-slate-900 border-t border-slate-200 shadow-xl">
              <div className="max-w-[1440px] w-full mx-auto px-4 md:px-6 xl:px-10 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(staffMenuFor(currentRole).find((g) => g.title === expandedAdminGroup)?.items || []).map((item) => (
                  isStaticStaffHref(item.href) ? (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setExpandedAdminGroup(null)}
                      className="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl text-base font-bold text-gray-800 hover:bg-blue-50 hover:text-[#00008b] border border-slate-100 transition-colors"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={item.href}
                      to={item.href}
                      onClick={() => setExpandedAdminGroup(null)}
                      className="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl text-base font-bold text-gray-800 hover:bg-blue-50 hover:text-[#00008b] border border-slate-100 transition-colors"
                    >
                      {item.label}
                    </Link>
                  )
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </nav>
    </header>
  );
}
