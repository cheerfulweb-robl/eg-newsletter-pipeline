// LOCKED FORM: All public, business portal, and admin forms are locked from accidental changes.
// You MUST ask for explicit user permission before making any future edits to this file.
import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldCheck,
  Edit3,
  Link2,
  BarChart3,
  Gift,
  Sparkles,
  Megaphone,
  ArrowRight,
  MailCheck,
  Store,
  ArrowDown,
} from 'lucide-react';
import ListingSubmissionForm from '../components/submission/ListingSubmissionForm';

export default function ClaimBenefits() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash === '#submit-business-form') {
      const el = document.getElementById('submit-business-form');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  return (
    <div className="max-w-5xl mx-auto w-full px-4 md:px-10 py-10 space-y-8">
      {/* Hero Confirmation Banner */}
      <div className="bg-[#00008b] text-white p-7 md:p-10 rounded-3xl shadow-xl">
        <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-black bg-emerald-500/20 border border-emerald-300/30 text-emerald-200 px-3 py-1 rounded-full mb-4">
          <CheckCircle2 className="w-4 h-4" /> Free Local Business Directory &amp; Benefits
        </div>
        <h1 className="text-3xl md:text-4xl font-black tracking-tight mb-3">
          Welcome to Your Free Local Business &amp; Community Benefits
        </h1>
        <p className="text-blue-100 text-base md:text-lg max-w-3xl leading-relaxed font-medium">
          Add your business to the Welcome East Gwillimbury directory or claim your existing listing to unlock free profile editing, event &amp; special linking, and local traffic reports.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="#submit-business-form"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base transition-colors shadow-md"
          >
            <Store className="w-5 h-5" />
            <span>Submit Your Business Listing</span>
            <ArrowDown className="w-4 h-4" />
          </a>
          <Link
            to="/directory"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-base transition-colors"
          >
            <span>Search Existing Directory</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Unified Business Listing Submission Form (identical to all other public & admin forms) */}
      <section
        id="submit-business-form"
        className="bg-white border-2 border-[#00008b]/20 rounded-3xl p-4 sm:p-6 md:p-8 shadow-md scroll-mt-24"
      >
        <div className="flex items-start gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0 text-[#00008b]">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-900">Submit Your Business to the Directory</h2>
            <p className="text-base text-slate-600 mt-1">
              Free for East Gwillimbury businesses, venues, and community organizations. Looking to join the newcomer coupon program instead?{' '}
              <a href="/hamper/apply.html" className="font-bold text-[#00008b] underline hover:text-blue-800">
                Apply for the Welcome Hamper
              </a>
              .
            </p>
          </div>
        </div>

        <ListingSubmissionForm kind="business" embedded />
      </section>

      {/* Section 1: What Happens Next */}
      <section className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-sm">
        <div className="flex items-center gap-2.5 mb-4">
          <MailCheck className="w-6 h-6 text-[#00008b]" />
          <h2 className="text-xl md:text-2xl font-black text-slate-900">1. What Happens Next</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-black uppercase tracking-wider text-[#00008b]">Step 1</span>
            <h3 className="font-bold text-slate-900 mt-1">Confirm Your Email</h3>
            <p className="text-base text-slate-600 mt-1">
              If you received a 1-time confirmation link, click it so your submission or claim enters our verification queue right away.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-black uppercase tracking-wider text-[#00008b]">Step 2</span>
            <h3 className="font-bold text-slate-900 mt-1">Quick Admin Review</h3>
            <p className="text-base text-slate-600 mt-1">
              Our local team reviews your details (and completes phone or document verification for business claims) to keep listings accurate.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-black uppercase tracking-wider text-[#00008b]">Step 3</span>
            <h3 className="font-bold text-slate-900 mt-1">Go Live &amp; Unlock Portal</h3>
            <p className="text-base text-slate-600 mt-1">
              Approved listings appear across the website &amp; twice-weekly newsletter, and verified owners unlock the Business Portal.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Free Benefits Included */}
      <section className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-sm">
        <div className="flex items-center gap-2.5 mb-4">
          <ShieldCheck className="w-6 h-6 text-emerald-700" />
          <h2 className="text-xl md:text-2xl font-black text-slate-900">2. Free Benefits Included With Your Listing</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Verified Business Badge</h3>
              <p className="text-base text-slate-600 mt-0.5">
                Build instant trust with East Gwillimbury residents and newcomers on your public directory page.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <Edit3 className="w-5 h-5 text-[#00008b] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Direct Profile Editing</h3>
              <p className="text-base text-slate-600 mt-0.5">
                Update your hours, phone number, website, public description, and photos anytime.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <Link2 className="w-5 h-5 text-[#00008b] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Automatic Offer &amp; Event Linking</h3>
              <p className="text-base text-slate-600 mt-0.5">
                Your current and upcoming Events, Dining Specials, and Store Sales are automatically linked and published on your business page.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <BarChart3 className="w-5 h-5 text-[#00008b] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Free &amp; Sponsored Traffic Reports — As Easy as Turning Them On</h3>
              <p className="text-base text-slate-600 mt-0.5">
                Once your claimed business is verified, turning on your automated weekly &amp; monthly listing traffic reports is as easy as flipping a single toggle inside the Business Portal—tracking resident views of your Business Page, Events, Dining Specials &amp; Store Sales, plus website, phone, and Google Maps click-throughs. Sponsored advertisers also receive full impression, view, and click analytics across Quick Search pills, Polaroid Photo Gallery cards, Hero/Weekend Spotlights, and Twice-Weekly Newsletters.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50/70 border border-amber-200 sm:col-span-2">
            <Gift className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-slate-900">Welcome Hamper Newcomer Perks</h3>
              <p className="text-base text-slate-600 mt-0.5">
                Eligible to offer a free digital welcome perk to new East Gwillimbury residents through our Welcome Hamper &amp; Digital Wallet.{' '}
                <a href="/hamper/apply.html" className="font-bold text-[#00008b] underline hover:text-blue-800">
                  Apply for Welcome Hamper &rarr;
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Optional Paid Advertising & Boosts */}
      <section className="bg-gradient-to-br from-slate-900 to-[#00008b] text-white rounded-3xl p-6 md:p-8 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
              <Megaphone className="w-4 h-4" /> 3. Optional Advertising &amp; Boosts
            </div>
            <h2 className="text-2xl font-black">Want Extra Visibility Across East Gwillimbury?</h2>
            <p className="text-blue-100 text-base leading-relaxed">
              Upgrade anytime with a Featured Hero / Weekend Spotlight placement, Sitewide Photo Gallery spot, Quick Search Sponsored pill, or Twice-Weekly Newsletter Sponsorship.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/advertise"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base uppercase tracking-wider transition-colors"
            >
              <Sparkles className="w-4 h-4" /> View Ad Options <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/directory"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-base transition-colors"
            >
              Browse Directory
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
