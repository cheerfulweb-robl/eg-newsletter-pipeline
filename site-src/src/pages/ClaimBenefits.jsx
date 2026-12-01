import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  AlertTriangle,
  ExternalLink,
  ArrowDown,
  Camera,
  Search,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { BUSINESS_CATEGORIES } from '../utils/businessCategories';
import { COMMUNITY_OPTIONS } from '../components/submission/submissionLogic';
import { businessesMatch, normalizeBusinessMatchKey } from '../utils/businessMatch';
import { normalizeLink } from '../utils/links';
import { formatPhoneNumber } from '../services/discoveryService';

const INPUT_CLASS =
  'w-full min-w-0 min-h-[44px] px-4 py-3 rounded-xl border border-slate-300 text-base font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#00008b]';
const LABEL_CLASS = 'block text-sm font-black text-slate-800 mb-1.5';

export default function ClaimBenefits() {
  const location = useLocation();
  const navigate = useNavigate();
  const [directoryBusinesses, setDirectoryBusinesses] = useState([]);
  const [form, setForm] = useState({
    name: '',
    category: '',
    community: '',
    location: '',
    phone: '',
    link: '',
    contactEmail: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [submittedBiz, setSubmittedBiz] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase
          .from('directory_listings')
          .select('id, name, slug, community, location, phone, link, status')
          .or('status.eq.approved,status.is.null')
          .order('name', { ascending: true })
          .limit(1500);
        if (alive && Array.isArray(data)) setDirectoryBusinesses(data);
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (location.hash === '#submit-business-form') {
      const el = document.getElementById('submit-business-form');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const possibleMatches = useMemo(() => {
    const q = form.name.trim();
    const phoneDigits = form.phone.replace(/\D+/g, '').replace(/^1(?=\d{10}$)/, '');
    if (q.length < 2 && phoneDigits.length < 10) return [];
    const qKey = normalizeBusinessMatchKey(q);
    const qLow = q.toLowerCase();
    return directoryBusinesses
      .filter((b) => {
        if (q.length >= 3 && businessesMatch(q, b.name)) return true;
        if (qKey.length >= 4) {
          const bk = normalizeBusinessMatchKey(b.name);
          if (bk && (bk.includes(qKey) || qKey.includes(bk))) return true;
        }
        if (qLow.length >= 2 && String(b.name || '').toLowerCase().includes(qLow)) return true;
        if (phoneDigits.length === 10) {
          const bp = String(b.phone || '').replace(/\D+/g, '').replace(/^1(?=\d{10}$)/, '');
          if (bp === phoneDigits) return true;
        }
        return false;
      })
      .slice(0, 5);
  }, [form.name, form.phone, directoryBusinesses]);

  const exactMatch = useMemo(() => {
    const q = form.name.trim();
    if (q.length < 3) return null;
    return possibleMatches.find((b) => businessesMatch(q, b.name)) || null;
  }, [form.name, possibleMatches]);

  const updateField = (key) => (e) => {
    const val = key === 'phone' ? formatPhoneNumber(e.target.value) : e.target.value;
    setForm((prev) => ({ ...prev, [key]: val }));
    setErrorMsg('');
    setDuplicateAlert(null);
  };

  const handleBusinessSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setDuplicateAlert(null);

    const name = form.name.trim();
    const category = form.category.trim();
    const community = form.community === 'All East Gwillimbury' ? 'East Gwillimbury' : form.community.trim();
    const loc = form.location.trim();
    const email = form.contactEmail.trim().toLowerCase();
    const notes = form.notes.trim();
    const cleanLink = form.link.trim() ? normalizeLink(form.link.trim()) : '';

    if (name.length < 2) return setErrorMsg('Please enter your business or organization name.');
    if (!category) return setErrorMsg('Please choose a business category.');
    if (!community) return setErrorMsg('Please choose your community area.');
    if (loc.length < 3) return setErrorMsg('Please enter your street address or service area.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErrorMsg('Please enter a valid contact email address.');
    if (form.link.trim() && cleanLink === null) {
      return setErrorMsg('Please enter a valid website URL (for example, https://yourbusiness.ca).');
    }
    if (cleanLink && /^https?:\/\/(www\.)?welcomeeg\.ca(\/|$)/i.test(cleanLink)) {
      return setErrorMsg('Please enter your own business website URL (or leave Website blank).');
    }
    if (notes.length < 10) return setErrorMsg('Please add a brief description of your business and services.');

    if (exactMatch) {
      setDuplicateAlert(exactMatch);
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('wg_submit_business_listing', {
        p_name: name,
        p_category: category,
        p_community: community,
        p_location: loc,
        p_phone: form.phone.trim() || null,
        p_link: cleanLink || null,
        p_contact_email: email,
        p_notes: notes,
      });
      if (error) throw error;
      if (data && data.duplicate) {
        setDuplicateAlert({
          id: data.existing_id,
          name: data.existing_name,
          slug: data.existing_slug,
          community: data.existing_community,
        });
        return;
      }
      if (!data || !data.ok) {
        throw new Error((data && data.error) || 'Could not submit business listing. Please try again.');
      }
      setSubmittedBiz({ name, category, community, slug: data.slug || '' });
      setForm({ name: '', category: '', community: '', location: '', phone: '', link: '', contactEmail: '', notes: '' });
      navigate('/advertise', {
        state: {
          submitted: {
            kind: 'business',
            title: name,
            businessName: name,
            category,
            community,
            email,
            needsVerification: false,
          },
        },
      });
    } catch (err) {
      console.error('Business submission error:', err);
      setErrorMsg(err.message || 'Unable to submit your business right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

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

      {/* Dedicated Business Listing Submission Form */}
      <section
        id="submit-business-form"
        className="bg-white border-2 border-[#00008b]/20 rounded-3xl p-6 md:p-8 shadow-md scroll-mt-24"
      >
        <div className="flex items-start gap-3 mb-4">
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

        {/* Always-Visible Duplicate Prevention Notice */}
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-base leading-snug">
            <strong className="font-black">Duplicate Check:</strong> Please do not create a new business listing if your business is already in our directory. Start typing your business name below — if it already exists, open the existing page to claim it, update details, or attach new events, dining specials, and sales directly to it.
          </div>
        </div>

        {/* CheerfulScan Quick Scan Callout */}
        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-start gap-3 text-left">
          <Camera className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base leading-relaxed font-medium">
            Don&apos;t have your menu or event poster or sale flyer scanned? Add it in seconds by taking a picture at{' '}
            <a
              href="https://cheerfulscan.ca/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-black text-[#00008b] underline hover:text-blue-900"
            >
              <span>https://cheerfulscan.ca/</span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>{' '}
            then submit it.
          </p>
        </div>

        {submittedBiz ? (
          <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 space-y-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
              <h3 className="text-xl font-black">Business Submission Received!</h3>
            </div>
            <p className="text-base leading-relaxed">
              Thank you! <strong>{submittedBiz.name}</strong> ({submittedBiz.category} · {submittedBiz.community}) has been submitted for quick admin review. Once approved, it will go live in the Welcome East Gwillimbury Business Directory.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to={`/submission?tab=events&business=${encodeURIComponent(submittedBiz.name)}`}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white font-bold text-base transition-colors"
              >
                <span>Add an Event, Dining Special, or Sale</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setSubmittedBiz(null)}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-emerald-400 text-emerald-900 font-bold text-base hover:bg-emerald-100 transition-colors"
              >
                Submit Another Business
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleBusinessSubmit} noValidate className="space-y-5">
            <div>
              <label htmlFor="biz-signup-name" className={LABEL_CLASS}>
                Business / Organization Name / Search <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  id="biz-signup-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={updateField('name')}
                  placeholder="Search existing listings first, or enter a new business name..."
                  className={`${INPUT_CLASS} pl-11`}
                />
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Start typing to check if your business is already listed before creating a new page.
              </p>
            </div>

            {/* Live Duplicate Warning Box */}
            {(possibleMatches.length > 0 || duplicateAlert) && (
              <div
                role="alert"
                className="p-4 sm:p-5 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-lg font-black text-amber-950">
                      Duplicate Warning: Existing Business Listing Found
                    </h3>
                    <p className="text-base text-amber-900 mt-0.5">
                      Please do <strong>not</strong> create a duplicate business listing. Use the existing listing below to claim ownership, request updates, or post events, dining specials, and sales to it:
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {(duplicateAlert ? [duplicateAlert] : possibleMatches).map((m) => (
                    <div
                      key={m.id || m.slug}
                      className="p-3.5 rounded-xl bg-white border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-black text-base text-slate-900">{m.name}</p>
                        <p className="text-base text-slate-600">
                          {[m.community, m.location].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {m.slug && (
                          <Link
                            to={`/businesses/${m.slug}`}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white font-bold text-base transition-colors"
                          >
                            <span>Open Existing Listing</span>
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                        )}
                        <Link
                          to={`/submission?tab=events&business=${encodeURIComponent(m.name || '')}`}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-400 text-amber-950 font-bold text-base transition-colors"
                        >
                          <span>Add Info / Event</span>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="biz-signup-category" className={LABEL_CLASS}>
                  Business Category <span className="text-rose-600">*</span>
                </label>
                <select
                  id="biz-signup-category"
                  required
                  value={form.category}
                  onChange={updateField('category')}
                  className={INPUT_CLASS}
                >
                  <option value="" disabled>Choose a category…</option>
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="biz-signup-community" className={LABEL_CLASS}>
                  Community Area <span className="text-rose-600">*</span>
                </label>
                <select
                  id="biz-signup-community"
                  required
                  value={form.community}
                  onChange={updateField('community')}
                  className={INPUT_CLASS}
                >
                  <option value="" disabled>Choose your community…</option>
                  {COMMUNITY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="biz-signup-location" className={LABEL_CLASS}>
                Street Address or Service Area <span className="text-rose-600">*</span>
              </label>
              <input
                id="biz-signup-location"
                type="text"
                required
                value={form.location}
                onChange={updateField('location')}
                placeholder="e.g. 19466 Yonge St, Holland Landing, ON"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="biz-signup-phone" className={LABEL_CLASS}>
                  Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="biz-signup-phone"
                  type="tel"
                  value={form.phone}
                  onChange={updateField('phone')}
                  placeholder="(905) 555-1234"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="biz-signup-link" className={LABEL_CLASS}>
                  Business Website <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="biz-signup-link"
                  type="url"
                  value={form.link}
                  onChange={updateField('link')}
                  placeholder="https://yourbusiness.ca"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="biz-signup-email" className={LABEL_CLASS}>
                  Contact Email <span className="text-rose-600">*</span>
                </label>
                <input
                  id="biz-signup-email"
                  type="email"
                  required
                  value={form.contactEmail}
                  onChange={updateField('contactEmail')}
                  placeholder="owner@yourbusiness.ca"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="biz-signup-notes" className={LABEL_CLASS}>
                Public Business Description &amp; Services Offered <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="biz-signup-notes"
                rows={4}
                required
                value={form.notes}
                onChange={updateField('notes')}
                placeholder="Describe what your business offers, key products or services, and hours so residents can find you in local search..."
                className={INPUT_CLASS}
              />
            </div>

            {errorMsg && (
              <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-base font-bold">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className="text-base text-slate-600">
                Already listed? Use the search above to open your page and click <strong>Claim This Business</strong>.
              </p>
              <button
                type="submit"
                disabled={submitting || Boolean(exactMatch)}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-50 text-white font-black text-base shadow-md transition-colors"
              >
                <Store className="w-5 h-5" />
                <span>{submitting ? 'Submitting...' : exactMatch ? 'Listing Already Exists (Use Existing Above)' : 'Submit Business for Free Review →'}</span>
              </button>
            </div>
          </form>
        )}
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
