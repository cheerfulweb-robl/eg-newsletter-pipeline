import React from 'react';

import { BrowserRouter as Router, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabaseClient';
import { 
  resolveUserRole, 
  ROLES, 
  canAccessSubmit, 
  canAccessWallet, 
  canAccessRedemption, 
  canAccessAdminTools 
} from './utils/roleAccess';

import Navbar from './components/Navbar.jsx';
import HeroGallery from './components/HeroGallery.jsx';
import MobileBottomNav from './components/MobileBottomNav.jsx';

// /admin lives outside the SPA (static staff portal), so leave React Router with a full page load.
function StaffPortalRedirect() {
  React.useEffect(() => { window.location.replace('/staff/admin-approvals.html'); }, []);
  return null;
}

// Hamper pages live outside the SPA under website/hamper/
function HamperRedirect({ to = '/hamper/' }) {
  React.useEffect(() => { window.location.replace(to); }, [to]);
  return null;
}
import Footer from './components/Footer.jsx';
import BugReportModal from './components/BugReportModal.jsx';
import ScrollToTop from './components/ScrollToTop.jsx';
import AskWgWidget from './components/AskWgWidget.jsx';

const Home = React.lazy(() => import('./pages/Home.jsx'));
const Privacy = React.lazy(() => import('./pages/Privacy.jsx'));
const Contact = React.lazy(() => import('./pages/Contact.jsx'));
const Advertise = React.lazy(() => import('./pages/Advertise.jsx'));
const Terms = React.lazy(() => import('./pages/Terms.jsx'));
const NewsletterArchive = React.lazy(() => import('./pages/NewsletterArchive.jsx'));
const NewsletterSubscribe = React.lazy(() => import('./pages/NewsletterSubscribe.jsx'));
const Pressroom = React.lazy(() => import('./pages/Pressroom.jsx'));
const PressArticle = React.lazy(() => import('./pages/PressArticle.jsx'));
const KnowledgeBase = React.lazy(() => import('./pages/KnowledgeBase.jsx'));
const PortalLogin = React.lazy(() => import('./pages/PortalLogin.jsx'));
const CreateAccount = React.lazy(() => import('./pages/CreateAccount.jsx'));
const Sales = React.lazy(() => import('./pages/Sales.jsx'));
const AllOffers = React.lazy(() => import('./pages/AllOffers.jsx'));
const Directory = React.lazy(() => import('./pages/Directory.jsx'));
const EventsCalendar = React.lazy(() => import('./pages/EventsCalendar.jsx'));
const EventPartnerLogin = React.lazy(() => import('./pages/EventPartnerLogin.jsx'));
const WeekendPlanner = React.lazy(() => import('./pages/WeekendPlanner.jsx'));
const FeaturedEvents = React.lazy(() => import('./pages/FeaturedEvents.jsx'));
const EventDetails = React.lazy(() => import('./pages/EventDetails.jsx'));
const MultiSubmission = React.lazy(() => import('./pages/MultiSubmission.jsx'));
const MerchantPortalRedirect = React.lazy(() => import('./pages/MerchantPortalRedirect.jsx'));
const MySubmissions = React.lazy(() => import('./pages/MySubmissions.jsx'));
const BusinessPage = React.lazy(() => import('./pages/BusinessPage.jsx'));
const ResidentDiscovery = React.lazy(() => import('./pages/ResidentDiscovery.jsx'));
const Newsroom = React.lazy(() => import('./pages/Newsroom.jsx'));
const Corrections = React.lazy(() => import('./pages/Corrections.jsx'));
const Dining = React.lazy(() => import('./pages/Dining.jsx'));
const DiningDetails = React.lazy(() => import('./pages/DiningDetails.jsx'));
const CommunityWeather = React.lazy(() => import('./pages/CommunityWeather.jsx'));
const ChristmasLights = React.lazy(() => import('./pages/ChristmasLights.jsx'));
const ClaimBenefits = React.lazy(() => import('./pages/ClaimBenefits.jsx'));

const ROUTE_META = [
  { match: /^\/$/, title: 'Welcome East Gwillimbury | Community Events, Arts & Local Directory', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/dining/, title: 'Local Dining & Restaurants | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/eatlocal-WelcomeEG.png' },
  { match: /^\/restaurant/, title: 'Local Dining & Restaurants | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/eatlocal-WelcomeEG.png' },
  { match: /^\/sales/, title: 'Local Sales & Store Deals | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/shoplocal-WelcomeEG.png' },
  { match: /^\/offers/, title: 'All Local Offers & Perks | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/shoplocal-WelcomeEG.png' },
  { match: /^\/directory/, title: 'Business Directory | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/business-spotlight-WelcomeEG.png' },
  { match: /^\/businesses/, title: 'Local Businesses | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/business-spotlight-WelcomeEG.png' },
  { match: /^\/events/, title: 'Events Calendar | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/calendar/, title: 'Events Calendar | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/(this-weekend|weekend)/, title: 'This Weekend in East Gwillimbury | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/christmas-lights/, title: 'York Region Lights — Holiday Map | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/(discovery|explore)/, title: 'Ask WEG Local Discovery | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/(newsletter|editions)/, title: 'Newsletter Archive | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/subscribe/, title: 'Subscribe to Newsletter | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/newsroom/, title: 'Local Newsroom | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/press/, title: 'Pressroom | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/press-release-og.jpg' },
  { match: /^\/weather/, title: '7-Day Community Weather | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/knowledge-base/, title: 'Help Center | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/advertise/, title: 'Advertise & Sponsor | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/submission/, title: 'Submit a Listing | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/claim-benefits/, title: 'Free Business & Listing Benefits | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/business-spotlight-WelcomeEG.png' },
  { match: /^\/contact/, title: 'Contact Us | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/privacy/, title: 'Privacy Policy | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
  { match: /^\/terms/, title: 'Terms of Use | Welcome East Gwillimbury', ogImage: 'https://welcomeeg.ca/default-welcome-eg-og.jpg' },
];

function RouteMetaHandler() {
  const { pathname } = useLocation();
  React.useEffect(() => {
    const path = (pathname || '/').toLowerCase();
    const matched = ROUTE_META.find((r) => r.match.test(path));
    const title = matched ? matched.title : 'Welcome East Gwillimbury | Community Events, Arts & Local Directory';
    const ogImage = matched ? matched.ogImage : 'https://welcomeeg.ca/default-welcome-eg-og.jpg';
    document.title = title;
    const setMeta = (attr, key, val) => {
      const el = document.querySelector(`meta[${attr}="${key}"]`);
      if (el) el.setAttribute('content', val);
    };
    setMeta('property', 'og:title', title);
    setMeta('name', 'twitter:title', title);
    setMeta('property', 'og:image', ogImage);
    setMeta('name', 'twitter:image', ogImage);
    setMeta('property', 'og:url', `https://welcomeeg.ca${pathname || '/'}`);
  }, [pathname]);
  return null;
}

function RouteFallback() {
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00008b]"></div>
    </div>
  );
}




function ProtectedRoute({ children, checkPermission, fallbackPath = '/login' }) {
  const [loading, setLoading] = React.useState(true);
  const [allowed, setAllowed] = React.useState(false);
  const location = useLocation();

  React.useEffect(() => {
    let mounted = true;
    async function verify() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        let email = session?.user?.email || '';
        try {
          if (!email && typeof window !== 'undefined' && window.localStorage) {
            email = window.localStorage.getItem('wg_wallet_email') || window.localStorage.getItem('wg_user_email') || '';
          }
        } catch (_) {}

        let portalRole = '';
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            portalRole = window.localStorage.getItem('wg_user_role') || '';
          }
        } catch (_) {}

        let profileRole = '';
        if (session?.user?.id) {
          const { data: profile } = await supabase
            .from('user_profiles')
            .select('role')
            .eq('id', session.user.id)
            .maybeSingle();
          if (profile?.role) profileRole = profile.role;
        }

        const hasVerifiedSession = Boolean(session?.user?.email);
        const role = resolveUserRole(email, profileRole, portalRole, hasVerifiedSession);
        if (mounted) {
          const isPermitted = checkPermission ? checkPermission(role) : role !== ROLES.GUEST;
          setAllowed(isPermitted);
          setLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setAllowed(false);
          setLoading(false);
        }
      }
    }
    verify();
    return () => { mounted = false; };
  }, [checkPermission]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00008b]"></div>
      </div>
    );
  }

  if (!allowed) {
    const target = fallbackPath.includes('?') 
      ? `${fallbackPath}&redirect=${encodeURIComponent(location.pathname)}` 
      : `${fallbackPath}?redirect=${encodeURIComponent(location.pathname)}`;
    return <Navigate to={target} replace />;
  }

  return children;
}

function App() {

  return (

    <Router>
      <ScrollToTop />
      <RouteMetaHandler />
      <div className="min-h-screen bg-gray-50 flex flex-col font-sans text-gray-900 w-full max-w-full overflow-x-clip pb-16 lg:pb-0">

        <Navbar />
        <HeroGallery />

        <main id="main-content" className="flex-1 w-full min-w-0 flex flex-col overflow-x-clip max-w-full">

          <React.Suspense fallback={<RouteFallback />}>
          <Routes>

            <Route path="/" element={<Home />} />

            <Route path="/discovery" element={<ResidentDiscovery />} />

            <Route path="/explore" element={<ResidentDiscovery />} />

            <Route path="/this-weekend" element={<WeekendPlanner />} />
            <Route path="/weekend" element={<WeekendPlanner />} />
            <Route path="/christmas-lights" element={<ChristmasLights />} />
            <Route path="/christmas-lights/:community" element={<ChristmasLights />} />
            <Route path="/spotlight" element={<Navigate to="/" replace />} />
            <Route path="/featured" element={<Navigate to="/" replace />} />
            <Route path="/featured-events" element={<Navigate to="/" replace />} />
            <Route path="/past-spotlights" element={<Navigate to="/" replace />} />
            <Route path="/claim-benefits" element={<ClaimBenefits />} />

            <Route path="/offers" element={<AllOffers />} />

            <Route path="/directory" element={<Directory />} />
            <Route path="/businesses" element={<Navigate to="/directory" replace />} />
            <Route path="/businesses/:slug" element={<BusinessPage />} />
            <Route path="/weather" element={<CommunityWeather />} />
            <Route path="/weather/:community" element={<CommunityWeather />} />

            <Route path="/sales" element={<Sales />} />
            <Route path="/sales/:slug" element={<EventDetails />} />

            <Route path="/dining" element={<Dining />} />
            <Route path="/dining/:slug" element={<DiningDetails />} />

            <Route path="/restaurant" element={<Dining />} />
            <Route path="/restaurant/:slug" element={<DiningDetails />} />

            <Route path="/restaurants" element={<Dining />} />

            <Route path="/events" element={<EventsCalendar />} />

            <Route path="/events/:slug" element={<EventDetails />} />

            <Route path="/events/login" element={<EventPartnerLogin />} />

            <Route path="/events/login.html" element={<EventPartnerLogin />} />

            {/* Primary Navigation Paths */}
            <Route path="/calendar" element={<EventsCalendar />} />

            {/* Central Universal Login */}
            <Route path="/login" element={<PortalLogin />} />
            <Route path="/portals" element={<Navigate to="/login" replace />} />
            <Route path="/account" element={<Navigate to="/login" replace />} />
            <Route path="/join" element={<CreateAccount />} />
            <Route path="/register" element={<CreateAccount />} />
            <Route path="/signup" element={<CreateAccount />} />

            {/* Merchant Account Page (/merchant) */}
            <Route path="/my-submissions" element={<MySubmissions />} />
            <Route path="/merchant" element={<MerchantPortalRedirect />} />
            <Route path="/news/dashboard.html" element={<MerchantPortalRedirect />} />

            {/* Welcome Hamper & Digital Wallet Routes */}
            <Route path="/hamper" element={<HamperRedirect to="/hamper/" />} />
            <Route path="/hamper/*" element={<HamperRedirect to="/hamper/" />} />
            <Route path="/hamper-perks" element={<HamperRedirect to="/hamper/" />} />
            <Route path="/claim" element={<HamperRedirect to="/hamper/" />} />
            <Route path="/claim/*" element={<HamperRedirect to="/hamper/" />} />
            <Route path="/partner" element={<Navigate to="/partner" replace />} />
            <Route path="/wallet" element={<HamperRedirect to="/hamper/wallet.html" />} />
            <Route path="/wallet/*" element={<HamperRedirect to="/hamper/wallet.html" />} />
            <Route path="/verify" element={<HamperRedirect to="/hamper/redeem.html" />} />
            <Route path="/verify/*" element={<HamperRedirect to="/hamper/redeem.html" />} />
            <Route path="/redeem" element={<HamperRedirect to="/hamper/redeem.html" />} />
            <Route path="/redemption" element={<HamperRedirect to="/hamper/redeem.html" />} />

            {/* Event Submission Routes */}
            <Route path="/submission" element={<MultiSubmission />} />
            <Route path="/submission/:tab" element={<MultiSubmission />} />
            <Route path="/submit" element={<Navigate to="/submission?tab=events" replace />} />
            <Route path="/submit/event" element={<Navigate to="/submission?tab=events" replace />} />
            <Route path="/submit/events" element={<Navigate to="/submission?tab=events" replace />} />
            <Route path="/submit-event" element={<Navigate to="/submission?tab=events" replace />} />
            <Route path="/post-listing" element={<Navigate to="/submission?tab=events" replace />} />

            <Route path="/newsletter" element={<NewsletterArchive />} />

            <Route path="/editions" element={<NewsletterArchive />} />

            <Route path="/subscribe" element={<NewsletterSubscribe />} />

            <Route path="/newsroom" element={<Newsroom />} />
            <Route path="/news/newsroom.html" element={<Newsroom />} />
            <Route path="/news/newsroom" element={<Newsroom />} />

            <Route path="/corrections" element={<Corrections />} />

            <Route path="/press" element={<Pressroom />} />

            <Route path="/press/:slug" element={<PressArticle />} />

            <Route path="/knowledge-base" element={<KnowledgeBase />} />

            <Route path="/advertise" element={<Advertise />} />
            <Route path="/sponsor-search" element={<Advertise />} />

            <Route path="/privacy" element={<Privacy />} />

            <Route path="/contact" element={<Contact />} />

            <Route path="/terms" element={<Terms />} />

            <Route path="/admin" element={<StaffPortalRedirect />} />

          </Routes>
          </React.Suspense>

        </main>



        {/* Sleek, Compact Footer with Mobile/Tablet Accordion */}
        <Footer />
        <MobileBottomNav />
        <BugReportModal />
        <AskWgWidget />

      </div>

    </Router>

  );

}



export default App;

