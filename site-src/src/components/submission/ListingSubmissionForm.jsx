// LOCKED FORM: All public, business portal, and admin forms are locked from accidental changes.
// You MUST ask for explicit user permission before making any future edits to this file.
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Utensils,
  Tag,
  MapPin,
  ExternalLink,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Store,
  Mail,
  User,
  Phone,
  ShieldCheck,
  Camera,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  Inbox,
  CheckCircle2,
  Clock,
  Link2
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { hasMerchantLink, normalizeLink } from '../../utils/links';
import { businessesMatch, normalizeBusinessMatchKey } from '../../utils/businessMatch';
import { compressImageToWebP } from '../../utils/imageCompress';
import { BUSINESS_CATEGORIES } from '../../utils/businessCategories';
import { ROLES, resolveUserRole, canAccessStaffTools } from '../../utils/roleAccess';
import { phoneProblem } from '../../utils/phone';
import ImageUpload, { uploadCompressedImage } from '../ImageUpload';
import AgreementCheckboxes from '../AgreementCheckboxes';
import SchedulePicker from './SchedulePicker';
import ConnectedBusinessItems from './ConnectedBusinessItems';
import {
  GuidedField,
  GuidedProgressBar,
  GuidedSection,
  computeGuidedStates
} from '../forms/GuidedFormPrimitives';
import { generateSlug, getTorontoTodayMidnight, formatPhoneNumber } from '../../services/discoveryService';
import { sendSubmissionVerificationEmail, getInitialSubmissionStatus } from '../../services/emailService';
import { subscribeReader } from '../../services/newsletter';
import DuplicateWarningModal from './DuplicateWarningModal';
import {
  COMMUNITY_OPTIONS,
  DINING_SERVICE_OPTIONS,
  EVENT_CATEGORIES,
  SALE_CATEGORIES,
  buildDuplicateCheckParams,
  buildPayload,
  cleanTitle,
  computeSchedule,
  emptySchedule,
  isFieldRequired,
  isScheduleFilled,
  newsletterArea,
  scheduleFromRow,
  validateFields
} from './submissionLogic';

const INPUT = 'w-full min-w-0 min-h-[44px] px-4 py-3 rounded-xl border border-gray-300 text-base sm:text-sm font-semibold text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#00008b] text-left';
const ICON_INPUT = 'w-full min-w-0 min-h-[44px] pl-10 pr-4 py-3 rounded-xl border border-gray-300 text-base sm:text-sm font-semibold text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#00008b] text-left';
const ICON = 'w-4 h-4 text-gray-400 absolute left-3.5 top-3.5 pointer-events-none';
const CHECKBOX = 'mt-0.5 w-5 h-5 shrink-0 rounded border-gray-300 text-[#00008b] focus:ring-[#00008b]';

const GOAL_TABS = [
  { id: 'event', label: 'Event', Icon: Calendar },
  { id: 'dining', label: 'Dining Special', Icon: Utensils },
  { id: 'sale', label: 'Sale / Deal', Icon: Tag },
  { id: 'business', label: 'Business Page', Icon: Store },
];

const KINDS = {
  event: {
    badge: 'Community Calendar',
    badgeClass: 'bg-blue-100 text-[#00008b]',
    BadgeIcon: Calendar,
    heading: 'Submit Your East Gwillimbury Event',
    intro: 'Add your festival, market, concert, sporting event, workshop, or community gathering to the official Welcome East Gwillimbury calendar.',
    crumbTo: '/events',
    crumbLabel: 'Events',
    crumbCurrent: 'Submit Community Event',
    titleLabel: 'Event Title / Headline',
    titlePlaceholder: "e.g. Holland Landing Holiday Craft Market",
    businessLabel: 'Business / Organization Name',
    businessPlaceholder: 'Start typing to match an existing listing, or enter a host name...',
    BusinessIcon: Building2,
    locationLabel: 'Street Address / Location',
    locationPlaceholder: 'e.g. 19000 Leslie St (Civic Centre)',
    linkPlaceholder: 'https://yourgroup.org/event or Eventbrite URL',
    descriptionLabel: 'Description & Details',
    descriptionPlaceholder: 'Tell residents what to expect: highlights, activities, parking, accessibility and how to register...',
    photoLabel: 'Event Photo / Promotional Poster',
    submitLabel: 'Submit Event for Verification →',
    adminSubmitLabel: 'Save & Publish Event →',
    successHeading: 'Event Submitted!',
    successNoun: 'event',
    anotherLabel: 'Submit Another Event',
    errorFallback: 'Unable to submit event. Please check your information and try again.'
  },
  dining: {
    badge: 'East Gwillimbury Hospitality Hub',
    badgeClass: 'bg-orange-100 text-orange-800',
    BadgeIcon: Utensils,
    heading: 'Submit a Dining Special or Food Offer',
    intro: 'Share your weekly meal deals, chef specials, happy hours, or multi-day food features with local food lovers across East Gwillimbury.',
    crumbTo: '/dining',
    crumbLabel: 'Dining',
    crumbCurrent: 'Submit Dining Special',
    titleLabel: 'Dining Special Title',
    titlePlaceholder: 'e.g. Wednesday Wing Night & Half-Price Craft Pints',
    businessLabel: 'Restaurant / Business Name',
    businessPlaceholder: 'Start typing to match your existing restaurant page...',
    BusinessIcon: Store,
    locationLabel: 'Street Address / Location',
    locationPlaceholder: 'e.g. 19466 Yonge St, Holland Landing',
    linkPlaceholder: 'https://yourrestaurant.ca/menu',
    descriptionLabel: 'Description & Details',
    descriptionPlaceholder: 'Describe featured dishes, prices, reservation requirements or dietary options...',
    photoLabel: 'Restaurant Photo / Dish Feature',
    submitLabel: 'Submit Dining Special for Verification →',
    adminSubmitLabel: 'Save & Publish Dining Special →',
    successHeading: 'Dining Special Submitted!',
    successNoun: 'special',
    anotherLabel: 'Submit Another Special',
    errorFallback: 'Unable to submit dining special. Please check your information and try again.'
  },
  sale: {
    badge: 'Retail & Deals Directory',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    BadgeIcon: Tag,
    heading: 'Submit a Retail Sale or Store Promotion',
    intro: 'Reach East Gwillimbury shoppers by sharing your seasonal sales, clearance events, BOGO deals, or resident discounts.',
    crumbTo: '/sales',
    crumbLabel: 'Local Deals',
    crumbCurrent: 'Submit Retail Promotion',
    titleLabel: 'Sale Headline',
    titlePlaceholder: 'e.g. End of Season Winter Apparel Clearance',
    businessLabel: 'Business / Store Name',
    businessPlaceholder: 'Start typing to match your existing business page...',
    BusinessIcon: Store,
    locationLabel: 'Street Address / Location',
    locationPlaceholder: 'e.g. 19140 Yonge St, Holland Landing',
    linkPlaceholder: 'https://yourstore.ca/sale',
    descriptionLabel: 'Description & Sale Terms',
    descriptionPlaceholder: 'Outline what is on sale, eligibility, exclusions, coupon requirements or inventory limits...',
    photoLabel: 'Store Photo / Sale Flyer',
    submitLabel: 'Submit Sale for Verification →',
    adminSubmitLabel: 'Save & Publish Sale →',
    successHeading: 'Promotion Submitted!',
    successNoun: 'promotion',
    anotherLabel: 'Submit Another Deal',
    errorFallback: 'Unable to submit sale offer. Please check your information and try again.'
  },
  business: {
    badge: 'Free Business Directory',
    badgeClass: 'bg-indigo-100 text-indigo-900',
    BadgeIcon: Store,
    heading: 'Submit Your Business to the Directory',
    intro: 'Free for East Gwillimbury businesses, venues, and community organizations. Add your business page, hours, photos, and menu in one place.',
    crumbTo: '/directory',
    crumbLabel: 'Businesses',
    crumbCurrent: 'Submit Business',
    titleLabel: 'Tagline / Special Headline',
    titlePlaceholder: 'Optional short headline or seasonal highlight',
    businessLabel: 'Business / Organization Name / Search',
    businessPlaceholder: 'Search existing listings first, or enter a new business name...',
    BusinessIcon: Store,
    locationLabel: 'Street Address or Service Area',
    locationPlaceholder: 'e.g. 19466 Yonge St, Holland Landing, ON',
    linkPlaceholder: 'https://yourbusiness.ca',
    descriptionLabel: 'Public Business Description & Services Offered',
    descriptionPlaceholder: 'Describe what your business offers, key products or services, and what makes you local...',
    photoLabel: 'Main Business Photo',
    submitLabel: 'Submit Business for Free Review →',
    adminSubmitLabel: 'Save & Publish Business →',
    successHeading: 'Business Submitted!',
    successNoun: 'business listing',
    anotherLabel: 'Submit Another Business',
    errorFallback: 'Unable to submit business listing. Please check your information and try again.'
  }
};

function defaultExpiry90Days() {
  const d = new Date();
  d.setDate(d.getDate() + 90);
  return d.toISOString().slice(0, 10);
}

function fmtMetaDate(val) {
  if (!val) return '—';
  const s = String(val).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(`${s}T12:00:00Z`);
  return isNaN(d) ? s : d.toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
}

function appendPhotoPreservingExisting(prev, newUrl) {
  const url = String(newUrl || '').trim();
  if (!url) return prev;
  const existing = [prev.imageUrl, ...(Array.isArray(prev.galleryUrls) ? prev.galleryUrls : [])].filter(Boolean);
  if (existing.includes(url)) return prev;
  if (existing.length === 0) {
    return { ...prev, imageUrl: url };
  }
  const nextGallery = [...(Array.isArray(prev.galleryUrls) ? prev.galleryUrls : []), url].slice(0, 6);
  return { ...prev, galleryUrls: nextGallery };
}

function emptyFields(initialRow = null) {
  if (initialRow) {
    const contactParts = String(initialRow.contact_name || '').trim().split(/\s+/);
    const first = contactParts[0] || '';
    const last = contactParts.slice(1).join(' ');
    const rawImg = String(initialRow.image_url || '');
    const cleanImg = rawImg.startsWith('pending:') ? rawImg.slice(8) : rawImg;
    return {
      title: cleanTitle(initialRow.title || ''),
      businessName: initialRow.business_name || initialRow.name || '',
      eventCategory: initialRow.category || '',
      saleCategory: initialRow.sale_category || '',
      businessCategory: initialRow.category || '',
      serviceOptions: Array.isArray(initialRow.service_options)
        ? initialRow.service_options
        : (Array.isArray(initialRow.menu_items?.service_options) ? initialRow.menu_items.service_options : []),
      priceText: initialRow.price_text || '',
      hours: initialRow.hours || '',
      specialNotice: initialRow.special_notice || '',
      specialNoticeExpires: initialRow.special_notice_expires_at || '',
      location: initialRow.location || '',
      community: initialRow.community === 'East Gwillimbury' ? 'All East Gwillimbury' : (initialRow.community || ''),
      link: initialRow.link || '',
      summary: initialRow.summary || initialRow.notes || '',
      imageUrl: cleanImg,
      imageExpiresAt: initialRow.image_expires_at || '',
      defaultImageUrl: initialRow.default_image_url || '',
      galleryUrls: Array.isArray(initialRow.gallery_urls) ? initialRow.gallery_urls : [],
      menuSections: Array.isArray(initialRow.menu_items?.sections) ? initialRow.menu_items.sections : [],
      joinNewsletter: false,
      hamperContact: Boolean(initialRow.hamper_contact),
      firstName: first,
      lastName: last,
      email: initialRow.submitter_email || initialRow.contact_email || '',
      phone: formatPhoneNumber(initialRow.contact_phone || initialRow.phone || ''),
      agreePrivacy: true,
      agreeTerms: true,
      adminStatus: initialRow.status || 'approved',
      isSpotlight: Boolean(initialRow.is_spotlight),
      listingType: initialRow.listing_type || 'business',
      adminNotes: '',
      confirmerRole: initialRow.confirmer_role || 'owner',
      confirmedByName: initialRow.confirmed_by_name || '',
      venueName: initialRow.venue_name || '',
      venueDirectoryListingId: initialRow.venue_directory_listing_id || null,
      associateVenuePage: Boolean(initialRow.venue_directory_listing_id),
      expiresAfter: initialRow.expires_after ? String(initialRow.expires_after).slice(0, 10) : defaultExpiry90Days(),
    };
  }
  return {
    title: '',
    businessName: '',
    eventCategory: '',
    saleCategory: '',
    businessCategory: '',
    serviceOptions: [],
    priceText: '',
    hours: '',
    specialNotice: '',
    specialNoticeExpires: '',
    location: '',
    community: '',
    link: '',
    summary: '',
    imageUrl: '',
    imageExpiresAt: '',
    defaultImageUrl: '',
    galleryUrls: [],
    menuSections: [],
    joinNewsletter: false,
    hamperContact: false,
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    agreePrivacy: false,
    agreeTerms: false,
    adminStatus: 'approved',
    isSpotlight: false,
    listingType: 'business',
    adminNotes: '',
    confirmerRole: 'owner',
    confirmedByName: '',
    venueName: '',
    venueDirectoryListingId: null,
    associateVenuePage: false,
    expiresAfter: defaultExpiry90Days(),
  };
}

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function CheckRow({ checked, onChange, title, children }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer min-w-0">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className={CHECKBOX} />
      <span className="min-w-0 text-gray-900 text-sm font-bold leading-snug">
        {title}
        {children && <span className="block text-xs font-normal text-gray-600 mt-0.5">{children}</span>}
      </span>
    </label>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The single unified submission & editing form across Welcome East Gwillimbury:
 * Events, Dining Specials, Retail Sales, and Business Directory listings.
 * - Identical 5-section layout everywhere (Public, My Submissions Edit, and Admin)
 * - Absorbs Snap & Read Auto-Fill directly at the top (no standalone tool)
 * - Guided one-at-a-time "Next ->" highlighting for public users
 * - Zero required restrictions for signed-in Admins (save anytime, edit later)
 */
export default function ListingSubmissionForm({
  kind = 'event',
  embedded = false,
  mode = 'create',
  initialRow = null,
  isAdminOverride,
  embedRole = '',
  onSaved,
  onDeleted,
  onCancel,
}) {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const [activeKind, setActiveKind] = useState(KINDS[kind] ? kind : 'event');
  useEffect(() => {
    if (KINDS[kind]) setActiveKind(kind);
  }, [kind]);

  const k = KINDS[activeKind] || KINDS.event;
  const isEdit = mode === 'edit' && Boolean(initialRow);

  const [f, setF] = useState(() => emptyFields(initialRow));
  const profanityAttemptRef = useRef(0);
  useEffect(() => {
    if (initialRow || typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('rerun') !== '1') return;
      const raw = sessionStorage.getItem('wg_rerun_draft');
      if (!raw) return;
      sessionStorage.removeItem('wg_rerun_draft');
      const d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        setF((prev) => ({
          ...prev,
          title: d.title || prev.title,
          businessName: d.businessName || prev.businessName,
          summary: d.summary || prev.summary,
          priceText: d.priceText || prev.priceText,
          location: d.location || prev.location,
          community: d.community || prev.community,
          link: d.link || prev.link,
          imageUrl: d.imageUrl || prev.imageUrl,
          galleryUrls: Array.isArray(d.galleryUrls) ? d.galleryUrls : prev.galleryUrls,
          serviceOptions: Array.isArray(d.serviceOptions) ? d.serviceOptions : prev.serviceOptions,
        }));
        if (d.imageUrl || (Array.isArray(d.galleryUrls) && d.galleryUrls.length)) setPhotosOpen(true);
      }
    } catch (_) {}
  }, [initialRow]);
  const [schedule, setSchedule] = useState(() => (initialRow ? scheduleFromRow(initialRow, activeKind) : emptySchedule(activeKind)));
  const [submitting, setSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState(null);
  const [verifyEmail, setVerifyEmail] = useState({ state: null, text: '' });
  const [error, setError] = useState(null);
  const [duplicateWarning, setDuplicateWarning] = useState({
    isOpen: false,
    matchedListing: null,
    matchReasons: [],
    score: 0,
    pendingPayload: null
  });
  const [inlineDupWarning, setInlineDupWarning] = useState(null);
  const [photoLocked, setPhotoLocked] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoSavedMsg, setPhotoSavedMsg] = useState('');
  const [autoFillMode, setAutoFillMode] = useState('photo');
  const [importUrl, setImportUrl] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [showDefaultUrlInput, setShowDefaultUrlInput] = useState(false);

  // Detect verified Admin/Staff session unless explicitly overridden
  const [detectedAdmin, setDetectedAdmin] = useState(Boolean(isAdminOverride));
  const [adminEmail, setAdminEmail] = useState('');
  const isAdmin = isAdminOverride !== undefined ? Boolean(isAdminOverride) : detectedAdmin;

  // Collapsed optional cards (auto-expand when Snap & Read populates or existing data is present)
  const [menuOpen, setMenuOpen] = useState(() => Boolean(initialRow?.menu_items?.sections?.length));
  const [photosOpen, setPhotosOpen] = useState(() => Boolean(initialRow?.image_url || (Array.isArray(initialRow?.gallery_urls) && initialRow.gallery_urls.length)));

  // AI auto-fill tracking for calm "Auto-filled" badges
  const [aiFilledKeys, setAiFilledKeys] = useState(() => new Set());
  const markUserEdited = (key) => {
    setAiFilledKeys((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  // Directory businesses for live matching + duplicate protection
  const [directoryBusinesses, setDirectoryBusinesses] = useState([]);
  const [matchedDirectoryBiz, setMatchedDirectoryBiz] = useState(null);

  // Absorbed Snap & Read + Admin Email Inbox state
  const snapFileRef = useRef(null);
  const [snapReading, setSnapReading] = useState(false);
  const [snapFeedback, setSnapFeedback] = useState(null);
  const [inboxItems, setInboxItems] = useState([]);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [activeInboxId, setActiveInboxId] = useState('');

  useEffect(() => {
    if (isAdminOverride !== undefined) return undefined;
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const session = data?.session;
        const email = session?.user?.email || '';
        const uid = session?.user?.id || '';
        if (!alive || !email || !uid) return;
        let profileRole = '';
        let isActive = true;
        try {
          const { data: prof } = await supabase
            .from('user_profiles')
            .select('role, active')
            .eq('id', uid)
            .maybeSingle();
          if (prof) {
            profileRole = prof.role || '';
            if (prof.active === false) isActive = false;
          }
        } catch (_) {}
        const role = isActive ? resolveUserRole(email, profileRole, null, true) : ROLES.GUEST;
        if (alive && role !== ROLES.VIEWER && canAccessStaffTools(role)) {
          setDetectedAdmin(true);
          setAdminEmail(email.toLowerCase());
          setF((prev) => ({
            ...prev,
            email: prev.email || email.toLowerCase(),
          }));
        }
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, [isAdminOverride]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase
          .from('directory_listings')
          .select('id, name, slug, location, community, phone, link, category')
          .or('status.eq.approved,status.is.null')
          .order('name', { ascending: true })
          .limit(1500);
        if (alive && Array.isArray(data)) setDirectoryBusinesses(data);
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, []);

  async function emailErrorText(err) {
    if (!err) return '';
    try {
      const j = err.context && typeof err.context.json === 'function' ? await err.context.json() : null;
      if (j && j.error) return j.error;
    } catch (_) {}
    return err.message || '';
  }

  async function resendConfirmation() {
    if (!submittedData || !submittedData.id) return;
    setVerifyEmail({ state: 'sending', text: '' });
    const sent = await sendSubmissionVerificationEmail({
      contactEmail: submittedData.submitter_email, id: submittedData.id, status: 'pending_verification',
    });
    if (sent && sent.success) setVerifyEmail({ state: 'resent', text: '' });
    else setVerifyEmail({ state: 'failed', resendTried: true, text: (await emailErrorText(sent && sent.error)) || 'The email could not be sent. Please try again in a minute.' });
  }

  const applyExtractedData = (ex, rawImageDataUrl = '') => {
    if (!ex || typeof ex !== 'object') return;
    const touched = new Set();
    const rawDet = String(ex.detected_kind || '').trim().toLowerCase();
    const detectedKind = (rawDet === 'business_info' || rawDet === 'business')
      ? 'business'
      : rawDet === 'dining'
      ? 'dining'
      : rawDet === 'sale'
      ? 'sale'
      : rawDet === 'event'
      ? 'event'
      : null;
    const mismatchKind = !isEdit && detectedKind && detectedKind !== activeKind ? detectedKind : null;
    const exBizName = String(ex.business_name || '').trim();
    const matchedBiz = exBizName
      ? directoryBusinesses.find((b) => businessesMatch(exBizName, b.name))
      : null;
    const exVenueName = String(ex.venue_name || '').trim();
    const venueDiffers = exVenueName && (!exBizName || !businessesMatch(exVenueName, exBizName));
    const matchedVenueBiz = venueDiffers
      ? directoryBusinesses.find((b) => businessesMatch(exVenueName, b.name))
      : null;
    const exComm = String(ex.community || '').trim();
    const matchedComm = exComm
      ? COMMUNITY_OPTIONS.find((c) => c.toLowerCase() === exComm.toLowerCase() || exComm.toLowerCase().includes(c.toLowerCase()))
      : null;
    const exBizCat = String(ex.category || '').trim();
    const matchedBizCat = exBizCat
      ? BUSINESS_CATEGORIES.find((c) => c.toLowerCase() === exBizCat.toLowerCase())
      : null;

    const extractedSections = Array.isArray(ex.sections)
      ? ex.sections.map((sec) => ({
          name: String(sec.name || sec.title || 'Menu').trim(),
          raw_text: sec.raw_text || (Array.isArray(sec.items)
            ? sec.items.map((it) => [it.name, it.price ? `— ${it.price}` : '', it.description ? `(${it.description})` : ''].filter(Boolean).join(' ')).join('\n')
            : ''),
          items: Array.isArray(sec.items) ? sec.items : [],
        })).filter((s) => s.name || s.raw_text || s.items.length)
      : [];

    setF((prev) => {
      const next = { ...prev };
      if (ex.title) { next.title = cleanTitle(ex.title); touched.add('title'); }
      if (matchedBiz) { next.businessName = matchedBiz.name; touched.add('businessName'); }
      else if (exBizName) { next.businessName = exBizName; touched.add('businessName'); }
      if (venueDiffers) {
        next.venueName = matchedVenueBiz?.name || exVenueName;
        next.venueDirectoryListingId = null;
        next.associateVenuePage = false;
        next.confirmerRole = 'guest_host';
      }

      const locVal = String(ex.location || ex.address || '').trim() || matchedBiz?.location || '';
      if (locVal) { next.location = locVal; touched.add('location'); }

      const commVal = matchedComm || matchedBiz?.community || '';
      if (commVal) { next.community = commVal; touched.add('community'); }

      if (matchedBizCat) { next.businessCategory = matchedBizCat; touched.add('category'); }
      if (activeKind === 'event') {
        const lowerCat = exBizCat.toLowerCase();
        const directEvCat = EVENT_CATEGORIES.find(
          (c) => c.value.toLowerCase() === lowerCat || c.label.toLowerCase() === lowerCat
        );
        if (directEvCat) {
          next.eventCategory = directEvCat.value;
          touched.add('category');
        } else if (detectedKind === 'dining' || /\b(dining|restaurant|food|menu|cafe|café|bakery|pub|grill|bistro|dinner|lunch|breakfast)\b/i.test(exBizCat)) {
          next.eventCategory = 'dining';
          touched.add('category');
        } else if (detectedKind === 'sale' || /\b(sale|retail|store|promo|promotion|discount|clearance|deal)\b/i.test(exBizCat)) {
          next.eventCategory = 'special_sale';
          touched.add('category');
        }
      }

      if (ex.price_text) {
        next.priceText = String(ex.price_text).trim();
        touched.add('priceText');
      }
      if (ex.hours) { next.hours = String(ex.hours).trim(); touched.add('hours'); }
      if (ex.special_notice) { next.specialNotice = String(ex.special_notice).trim(); touched.add('specialNotice'); }
      if (ex.special_notice_expires_at) { next.specialNoticeExpires = String(ex.special_notice_expires_at).trim(); }
      if (ex.website) { next.link = String(ex.website).trim(); touched.add('link'); }
      if (ex.phone && !prev.phone) { next.phone = formatPhoneNumber(ex.phone); touched.add('phone'); }

      const descParts = [String(ex.summary || ex.description || '').trim(), String(ex.additional_info || '').trim()];
      if (activeKind !== 'sale' && ex.price_text && !descParts[0].includes(String(ex.price_text))) {
        descParts.push(`Price / Offer: ${String(ex.price_text).trim()}`);
      }
      const builtDesc = descParts.filter(Boolean).join('\n\n');
      if (builtDesc) { next.summary = builtDesc; touched.add('summary'); }

      if (Array.isArray(ex.service_options) && ex.service_options.length) {
        const mapped = ex.service_options
          .map((s) => String(s).replace(/Dine-In/i, 'Eat In').replace(/Take-Out/i, 'Take Out'))
          .filter((s) => DINING_SERVICE_OPTIONS.includes(s));
        if (mapped.length) next.serviceOptions = Array.from(new Set([...prev.serviceOptions, ...mapped]));
      }

      if (extractedSections.length) {
        const merged = (prev.menuSections || []).map((s) => ({ ...s, items: Array.isArray(s.items) ? [...s.items] : [] }));
        for (const inc of extractedSections) {
          const key = String(inc.name || '').trim().toLowerCase();
          const hit = key ? merged.find((m) => String(m.name || '').trim().toLowerCase() === key) : null;
          if (hit) {
            hit.items = [...hit.items, ...(Array.isArray(inc.items) ? inc.items : [])];
            hit.raw_text = [hit.raw_text, inc.raw_text].filter(Boolean).join('\n');
          } else {
            merged.push(inc);
          }
        }
        next.menuSections = merged;
      }
      if (rawImageDataUrl) {
        const withPhoto = appendPhotoPreservingExisting(next, rawImageDataUrl);
        next.imageUrl = withPhoto.imageUrl;
        next.galleryUrls = withPhoto.galleryUrls;
      }
      return next;
    });

    if (matchedBiz) setMatchedDirectoryBiz(matchedBiz);
    if (extractedSections.length) setMenuOpen(true);
    if (rawImageDataUrl) setPhotosOpen(true);

    const rawStartYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(ex.start_date || '').trim()) ? String(ex.start_date).trim() : '';
    const rawEndYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(ex.end_date || '').trim()) ? String(ex.end_date).trim() : '';
    const todayYmd = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
    const bumpToFutureYmd = (ymd) => {
      if (!ymd || ymd >= todayYmd) return ymd;
      const [yStr, mStr, dStr] = ymd.split('-');
      let y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      const d = parseInt(dStr, 10);
      if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return ymd;
      let candidate = ymd;
      for (let i = 0; i < 5 && candidate < todayYmd; i += 1) {
        y += 1;
        const safeDay = (m === 2 && d === 29 && !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) ? 28 : d;
        candidate = `${y}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
      }
      return candidate;
    };
    const startYmd = bumpToFutureYmd(rawStartYmd);
    const endYmd = bumpToFutureYmd(rawEndYmd);
    const dateWasBumped = Boolean((rawStartYmd && startYmd !== rawStartYmd) || (rawEndYmd && endYmd !== rawEndYmd));
    if (startYmd) {
      touched.add('schedule');
      if (endYmd && endYmd !== startYmd) {
        setSchedule((prev) => ({ ...prev, dateType: 'date_range', rangeStartDate: startYmd, rangeEndDate: endYmd >= startYmd ? endYmd : startYmd }));
      } else {
        setSchedule((prev) => ({ ...prev, dateType: 'one_time', singleDate: startYmd }));
      }
    }

    setAiFilledKeys(touched);
    const hasContent = touched.size > 0 || extractedSections.length > 0;
    const dateConfirmNote = dateWasBumped
      ? `The flyer date (${rawStartYmd || rawEndYmd}) was in the past, so we defaulted it to ${startYmd || endYmd} — please confirm this date is correct before saving.`
      : '';
    const mismatchLabel = mismatchKind
      ? (GOAL_TABS.find((t) => t.id === mismatchKind)?.label || mismatchKind)
      : '';
    const currentLabel = GOAL_TABS.find((t) => t.id === activeKind)?.label || activeKind;
    setSnapFeedback(
      hasContent
        ? dateWasBumped
          ? {
              ok: false,
              dateConfirmNote,
              suggestedKind: mismatchKind || null,
              text: `${dateConfirmNote}${mismatchLabel ? ` Also, you selected "${currentLabel}", but this looks like a "${mismatchLabel}". Is your category correct?` : ''}`,
            }
          : mismatchLabel
          ? {
              ok: false,
              dateConfirmNote: '',
              suggestedKind: mismatchKind,
              text: `Auto-filled! You selected "${currentLabel}", but this upload looks like a "${mismatchLabel}". Is your category correct?`,
            }
          : {
              ok: true,
              dateConfirmNote: '',
              text: matchedBiz
                ? `Auto-filled from your upload and matched "${matchedBiz.name}". Follow the blue Next highlight for any remaining required fields.`
                : 'Auto-filled from your upload! Follow the blue Next highlight to complete any remaining required fields.',
            }
        : {
            ok: false,
            dateConfirmNote: '',
            suggestedKind: mismatchKind || null,
            text: rawImageDataUrl
              ? 'Photo attached in Section 4, but AI could not read any text fields from this image. Try a sharper photo or fill in the fields below.'
              : 'AI could not read any text fields from that upload. Try a clearer image or fill in the fields below.',
          }
    );
  };

  const runSnapRead = async (dataUrl, { storagePath = '', mimeOverride = '', attachUrl = '' } = {}) => {
    let raw = String(dataUrl || '').trim();
    if (!raw && !storagePath) return;
    setSnapReading(true);
    setSnapFeedback({ ok: true, text: 'Reading with AI — auto-filling the form below...' });
    try {
      const photoToAttach = attachUrl || (mimeOverride === 'application/pdf' ? '' : raw);
      if (/^https?:\/\//i.test(raw) && !storagePath) {
        try {
          const resp = await fetch(raw);
          if (resp.ok) {
            const blob = await resp.blob();
            raw = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          }
        } catch (_) {}
      }
      const mimeMatch = raw.match(/^data:([^;]+);base64,/);
      const mimeType = mimeOverride || (mimeMatch ? mimeMatch[1] : 'image/webp');
      const base64 = raw.startsWith('data:') ? raw.replace(/^data:[^;]+;base64,/, '') : '';
      const targetKind = activeKind === 'business' ? 'business_info' : activeKind;

      if (isAdmin) {
        const { data: sData } = await supabase.auth.getSession();
        const token = sData?.session?.access_token || '';
        const { data, error: fnErr } = await supabase.functions.invoke('admin-extract-media', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: {
            target_kind: targetKind,
            business_name: f.businessName.trim(),
            image_base64: base64 || undefined,
            storage_path: storagePath || undefined,
            mime_type: mimeType,
          },
        });
        if (fnErr || !data?.ok || !data?.extracted) {
          let msg = data?.error || fnErr?.message || 'Could not read that upload automatically. You can still fill the form below.';
          try { const j = await fnErr?.context?.json?.(); if (j?.error) msg = j.error; } catch (_) {}
          setSnapFeedback({ ok: false, text: msg });
          return;
        }
        applyExtractedData(data.extracted, mimeType === 'application/pdf' ? '' : photoToAttach);
      } else {
        const { data, error: fnErr } = await supabase.functions.invoke('public-extract-media', {
          body: {
            target_kind: targetKind,
            image_base64: base64,
            mime_type: mimeType,
          },
        });
        if (fnErr || !data?.ok || !data?.extracted) {
          let msg = data?.error || fnErr?.message || 'Could not read that photo automatically. You can still fill in the form below.';
          try { const j = await fnErr?.context?.json?.(); if (j?.error) msg = j.error; } catch (_) {}
          setSnapFeedback({ ok: false, text: msg });
          return;
        }
        applyExtractedData(data.extracted, photoToAttach);
      }
    } catch (err) {
      setSnapFeedback({ ok: false, text: err?.message || 'Could not read that upload right now. You can still fill in the form manually.' });
    } finally {
      setSnapReading(false);
    }
  };

  const handleSnapFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const isPdf = file.type === 'application/pdf';
    if (!file.type.startsWith('image/') && !(isAdmin && isPdf)) {
      setSnapFeedback({ ok: false, text: isAdmin ? 'Please pick a JPG, PNG, WebP photo or PDF.' : 'Please pick a JPG, PNG, or WebP photo of your flyer, poster, menu, or business card.' });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setSnapFeedback({ ok: false, text: 'File must be 15 MB or smaller.' });
      return;
    }
    setSnapReading(true);
    setSnapFeedback({ ok: true, text: isPdf ? 'Preparing PDF...' : 'Compressing photo...' });
    try {
      if (isPdf) {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        await runSnapRead(`data:application/pdf;base64,${btoa(bin)}`, { mimeOverride: 'application/pdf' });
      } else {
        const { file: compressedFile, dataUrl } = await compressImageToWebP(file, { maxBytes: 150 * 1024, maxWidth: 1000 });
        const storedUrl = await uploadCompressedImage(compressedFile, dataUrl);
        setF((prev) => appendPhotoPreservingExisting(prev, storedUrl));
        setPhotosOpen(true);
        await runSnapRead(dataUrl, { attachUrl: storedUrl });
      }
    } catch (err) {
      setSnapReading(false);
      setSnapFeedback({ ok: false, text: err?.message || 'Could not process upload.' });
    }
  };

  const loadAdminInbox = async () => {
    setInboxOpen(true);
    setInboxLoading(true);
    try {
      const { data, error: qErr } = await supabase
        .from('extraction_inbox')
        .select('*')
        .eq('status', 'pending_preview')
        .order('created_at', { ascending: false })
        .limit(15);
      if (qErr) throw qErr;
      setInboxItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setSnapFeedback({ ok: false, text: 'Could not load emailed inbox: ' + (err?.message || err) });
    } finally {
      setInboxLoading(false);
    }
  };

  const readInboxItem = async (row) => {
    setActiveInboxId(row.id);
    if (row.target_kind && KINDS[row.target_kind]) setActiveKind(row.target_kind);
    if (row.business_name) setF((prev) => ({ ...prev, businessName: row.business_name }));
    let previewDataUrl = '';
    try {
      if (row.mime_type !== 'application/pdf' && row.storage_path) {
        const { data: signed } = await supabase.storage.from('extraction-inbox').createSignedUrl(row.storage_path, 600);
        if (signed?.signedUrl) previewDataUrl = signed.signedUrl;
      }
    } catch (_) {}
    await runSnapRead(previewDataUrl, { storagePath: row.storage_path, mimeOverride: row.mime_type || 'image/jpeg' });
  };

  const attachExistingBusiness = (biz) => {
    if (!biz) return;
    setMatchedDirectoryBiz(biz);
    setF((prev) => {
      const next = { ...prev, businessName: biz.name || prev.businessName };
      if (biz.location && !prev.location) next.location = biz.location;
      if (biz.community && !prev.community) next.community = biz.community;
      if (biz.phone && !prev.phone) next.phone = formatPhoneNumber(biz.phone);
      if (biz.link && hasMerchantLink(biz.link) && !prev.link) next.link = biz.link;
      if (biz.category && !prev.businessCategory) next.businessCategory = biz.category;
      return next;
    });
  };

  useEffect(() => {
    if (isEdit) return;
    const preBiz = new URLSearchParams(routeLocation.search).get('business');
    if (!preBiz || f.businessName) return;
    const match = directoryBusinesses.find((b) => businessesMatch(preBiz, b.name));
    if (match) attachExistingBusiness(match);
    else setF((prev) => (prev.businessName ? prev : { ...prev, businessName: preBiz }));
  }, [routeLocation.search, directoryBusinesses, isEdit]);

  const similarDirectoryMatches = useMemo(() => {
    const q = (f.businessName || '').trim();
    if (q.length < 3 || matchedDirectoryBiz) return [];
    const qKey = normalizeBusinessMatchKey(q);
    const qLow = q.toLowerCase();
    return directoryBusinesses.filter((b) => {
      if (businessesMatch(q, b.name)) return true;
      if (qKey.length >= 4) {
        const bk = normalizeBusinessMatchKey(b.name);
        if (bk && (bk.includes(qKey) || qKey.includes(bk))) return true;
      }
      if (qLow.length >= 4 && String(b.name || '').toLowerCase().includes(qLow)) return true;
      return false;
    }).slice(0, 4);
  }, [f.businessName, directoryBusinesses, matchedDirectoryBiz]);

  const exactBusinessMatch = useMemo(() => {
    if (activeKind !== 'business') return null;
    const q = (f.businessName || '').trim();
    if (q.length < 3) return null;
    return matchedDirectoryBiz || similarDirectoryMatches.find((b) => businessesMatch(q, b.name)) || null;
  }, [activeKind, f.businessName, matchedDirectoryBiz, similarDirectoryMatches]);

  const set = (key) => (val) => {
    markUserEdited(key);
    setF((prev) => ({ ...prev, [key]: val }));
    if (error && (error.field === key || (error.field === 'name' && (key === 'firstName' || key === 'lastName')))) {
      setError(null);
    }
  };
  const onInput = (key) => (e) => set(key)(e.target.value);

  const onBusinessNameChange = (e) => {
    const val = e.target.value;
    markUserEdited('businessName');
    const norm = val.trim().toLowerCase();
    const match = norm ? directoryBusinesses.find((b) => (b.name || '').trim().toLowerCase() === norm) : null;
    setMatchedDirectoryBiz(match || null);
    setF((prev) => {
      const next = { ...prev, businessName: val };
      if (match) {
        if (match.location && !prev.location) next.location = match.location;
        if (match.community && !prev.community) next.community = match.community;
        if (match.phone && !prev.phone) next.phone = formatPhoneNumber(match.phone);
        if (match.link && hasMerchantLink(match.link) && !prev.link) next.link = match.link;
        if (match.category && !prev.businessCategory) next.businessCategory = match.category;
      }
      return next;
    });
  };

  const toggleService = (opt) =>
    setF((prev) => ({
      ...prev,
      serviceOptions: prev.serviceOptions.includes(opt)
        ? prev.serviceOptions.filter((o) => o !== opt)
        : [...prev.serviceOptions, opt]
    }));

  const addMenuSection = () => {
    setMenuOpen(true);
    setF((prev) => ({
      ...prev,
      menuSections: [...(prev.menuSections || []), { name: '', raw_text: '', items: [] }],
    }));
  };
  const updateMenuSection = (idx, field, val) => {
    setF((prev) => ({
      ...prev,
      menuSections: (prev.menuSections || []).map((s, i) => (i === idx ? { ...s, [field]: val } : s)),
    }));
  };
  const removeMenuSection = (idx) => {
    setF((prev) => ({
      ...prev,
      menuSections: (prev.menuSections || []).filter((_, i) => i !== idx),
    }));
  };

  const cleanImageForDb = (raw, stripPending = false) => {
    let val = String(raw || '').trim();
    if (!val || val.endsWith('/placeholder-500x500.jpg')) return null;
    if (stripPending && val.startsWith('pending:')) val = val.slice(8).trim();
    const check = val.startsWith('pending:') ? val.slice(8).trim() : val;
    if (!/^(https:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(check)) return null;
    return val;
  };

  const friendlyDbError = (rawErr, fallbackMsg = 'Could not save listing. Please check your details and try again.') => {
    const msg = typeof rawErr === 'string' ? rawErr : (rawErr?.message || '');
    if (/vendor_events_image_url_check/i.test(msg)) {
      return 'The image must be an uploaded photo or a valid https:// image link.';
    }
    if (/uq_vendor_events_biz_date_title|duplicate key value violates unique constraint/i.test(msg)) {
      return 'A listing with this same business, date, and title already exists. Edit the existing listing or change the title or date.';
    }
    return msg || fallbackMsg;
  };

  const fail = (message, field = null) => setError({ message: friendlyDbError(message), field });

  const handleAdminSavePhoto = async () => {
    if (!isAdmin) return;
    const cleanImg = cleanImageForDb(f.imageUrl, true);
    const cleanGallery = (Array.isArray(f.galleryUrls) ? f.galleryUrls : [])
      .map((u) => cleanImageForDb(u, true))
      .filter((u) => u && u !== cleanImg)
      .slice(0, 6);
    setF((prev) => ({ ...prev, imageUrl: cleanImg || '', galleryUrls: cleanGallery }));
    if (!isEdit || !initialRow?.id) {
      setPhotoSavedMsg('✓ Photos approved and ordered — submit the form to save this listing.');
      return;
    }
    setSavingPhoto(true);
    setPhotoSavedMsg('');
    try {
      const table = activeKind === 'business' ? 'directory_listings' : 'vendor_events';
      const patch = {
        image_url: cleanImg || null,
        gallery_urls: cleanGallery,
      };
      if (activeKind === 'business') {
        const cleanDef = f.defaultImageUrl ? cleanImageForDb(f.defaultImageUrl, true) : null;
        patch.default_image_url = cleanDef || null;
      }
      const { error: pErr } = await supabase.from(table).update(patch).eq('id', initialRow.id);
      if (pErr) throw pErr;
      setPhotoSavedMsg('✓ Photos, display order & default image saved.');
    } catch (err) {
      setPhotoSavedMsg(friendlyDbError(err, 'Could not save photos.'));
    } finally {
      setSavingPhoto(false);
    }
  };

  const runUrlImport = async () => {
    let url = String(importUrl || '').trim();
    if (!url) return setSnapBanner({ tone: 'error', text: 'Paste a web page link (https://...) first.' });
    if (/^www\./i.test(url)) url = `https://${url}`;
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) throw new Error('bad');
    } catch (_) {
      return setSnapBanner({ tone: 'error', text: 'Enter a valid web address starting with https://' });
    }
    setImportingUrl(true);
    setSnapBanner(null);
    try {
      const fn = isAdmin ? 'admin-extract-listing' : 'public-extract-media';
      const body = isAdmin
        ? { url, hint: activeKind, mode: activeKind === 'business' ? 'business' : undefined }
        : { url, expectedCategory: activeKind };
      const { data, error: fnErr } = await supabase.functions.invoke(fn, { body });
      if (fnErr || !data) throw new Error(fnErr?.message || 'Could not read that web page.');
      const bizMatch = Array.isArray(data.businesses) && data.businesses[0];
      const listMatch = Array.isArray(data.listings) && data.listings[0];
      const extracted = data.extracted || (bizMatch ? {
        detected_category: 'business',
        business_name: bizMatch.name,
        title: bizMatch.name,
        business_category: bizMatch.category,
        summary: bizMatch.notes,
        location: bizMatch.location,
        community: bizMatch.community,
        phone: bizMatch.phone,
        link: bizMatch.link || url,
        hours: bizMatch.hours,
      } : listMatch ? {
        detected_category: activeKind,
        title: listMatch.title,
        business_name: listMatch.business_name,
        summary: listMatch.summary,
        location: listMatch.location,
        community: listMatch.community,
        price_text: listMatch.price_text,
        phone: listMatch.contact_phone,
        link: listMatch.link || url,
        event_start_date: listMatch.event_start_date,
        expires_after: listMatch.expires_after,
      } : null);
      if (!extracted) {
        return setSnapBanner({ tone: 'warn', text: 'No listing details were found on that page. Please fill in the fields below.' });
      }
      applyExtractedData(extracted, '');
      if (!f.link && url) setF((prev) => ({ ...prev, link: prev.link || url }));
      setSnapBanner({ tone: 'ok', text: 'Web page details auto-filled below — review and edit before saving.' });
    } catch (err) {
      setSnapBanner({ tone: 'error', text: err?.message || 'Could not read that web page.' });
    } finally {
      setImportingUrl(false);
    }
  };

  // Compute live guided highlighting states across all 5 sections
  const guided = useMemo(() => {
    const req = (key) => isFieldRequired(activeKind, key, isAdmin);
    const items = [
      { key: 'title', section: 'basics', required: req('title'), filled: Boolean(cleanTitle(f.title)) },
      { key: 'businessName', section: 'basics', required: req('businessName'), filled: Boolean(String(f.businessName || '').trim()) },
      {
        key: 'category',
        section: 'basics',
        required: req('category'),
        filled: activeKind === 'event' ? Boolean(f.eventCategory) : activeKind === 'sale' ? Boolean(f.saleCategory) : activeKind === 'business' ? Boolean(f.businessCategory) : true,
      },
      { key: 'priceText', section: 'basics', required: req('priceText'), filled: Boolean(String(f.priceText || '').trim()) },
      { key: 'schedule', section: 'when_where', required: req('schedule'), filled: isScheduleFilled(activeKind, schedule) },
      { key: 'hours', section: 'when_where', required: false, filled: Boolean(String(f.hours || '').trim()) },
      { key: 'specialNotice', section: 'when_where', required: false, filled: Boolean(String(f.specialNotice || '').trim()) },
      { key: 'location', section: 'when_where', required: req('location'), filled: Boolean(String(f.location || '').trim()) },
      { key: 'community', section: 'when_where', required: req('community'), filled: Boolean(f.community) },
      { key: 'summary', section: 'details', required: req('summary'), filled: Boolean(String(f.summary || '').trim()) },
      { key: 'link', section: 'details', required: false, filled: Boolean(String(f.link || '').trim()) },
      { key: 'firstName', section: 'contact', required: !isEdit && req('firstName'), filled: Boolean(String(f.firstName || '').trim()) },
      { key: 'lastName', section: 'contact', required: !isEdit && req('lastName'), filled: Boolean(String(f.lastName || '').trim()) },
      { key: 'email', section: 'contact', required: !isEdit && req('email'), filled: EMAIL_RE.test(String(f.email || '').trim()) },
      { key: 'phone', section: 'contact', required: !isEdit && req('phone'), filled: !phoneProblem(f.phone) },
      { key: 'agreements', section: 'contact', required: !isEdit && req('agreements'), filled: Boolean(f.agreePrivacy && f.agreeTerms) },
    ];
    const mappedErrField = error?.field === 'name'
      ? (!String(f.firstName || '').trim() ? 'firstName' : 'lastName')
      : (error?.field || null);
    return computeGuidedStates(items, {
      isAdmin,
      errorField: mappedErrField,
      aiFilledKeys,
    });
  }, [activeKind, f, schedule, isAdmin, isEdit, error, aiFilledKeys]);

  const progressSections = useMemo(() => ([
    { id: 'basics', domId: `${activeKind}-sec-basics`, label: 'Basics' },
    { id: 'when_where', domId: `${activeKind}-sec-when-where`, label: 'When & Where' },
    { id: 'details', domId: `${activeKind}-sec-details`, label: 'Details & Menu' },
    { id: 'photos', domId: `${activeKind}-sec-photos`, label: 'Photos' },
    { id: 'contact', domId: `${activeKind}-sec-contact`, label: isAdmin ? 'Contact & Admin' : 'Your Contact' },
  ]), [activeKind, isAdmin]);

  const cleanMenuObject = () => {
    const cleanSections = (f.menuSections || [])
      .map((s) => ({
        name: String(s.name || s.title || '').trim(),
        raw_text: String(s.raw_text || '').trim(),
        items: Array.isArray(s.items) ? s.items : [],
      }))
      .filter((s) => s.name || s.raw_text || s.items.length > 0);
    const out = {};
    if (f.serviceOptions.length) out.service_options = f.serviceOptions;
    if (cleanSections.length) out.sections = cleanSections;
    return Object.keys(out).length ? out : null;
  };

  const finalizeListingSubmission = async (payload) => {
    setSubmitting(true);
    try {
      let insertPayload = { ...payload };
      if (!isAdmin) {
        let profRes = null;
        try {
          const { data: pData, error: pErr } = await supabase.functions.invoke('profanity-check', {
            body: {
              title: insertPayload.title,
              summary: insertPayload.summary,
              price_text: insertPayload.price_text,
              business_name: insertPayload.business_name,
              location: insertPayload.location,
            },
          });
          if (!pErr && pData) profRes = pData;
        } catch (_) {}

        if (profRes && profRes.flagged) {
          const wordList = (Array.isArray(profRes.maskedWords) && profRes.maskedWords.length
            ? profRes.maskedWords
            : ['p***hibited wording']).join(', ');
          if (profanityAttemptRef.current === 0) {
            profanityAttemptRef.current = 1;
            setSubmitting(false);
            fail(`Whoa there, sailor! Even the Holland River ducks blushed at "${wordList}". Swap out that wording and hit Submit again — your listing is ready to publish as soon as it's squeaky clean! (Submitting again with prohibited wording will hold your post for admin review and add a strike.)`, 'summary');
            return;
          }
          insertPayload.status = 'pending';
          insertPayload.confidence_notes = `Held by profanity filter (2nd attempt): ${wordList}`;
          payload.status = 'pending';
        }
      }
      let { error: insertError } = await supabase.from('vendor_events').insert([insertPayload]);
      if (insertError && /(gallery_urls|directory_listing_id|image_expires_at|venue_name|venue_directory_listing_id|confirmer_role|confirmed_by_name)/.test(insertError.message || '')) {
        const {
          gallery_urls: _g,
          directory_listing_id: _d,
          image_expires_at: _e,
          venue_name: _vn,
          venue_directory_listing_id: _vd,
          confirmer_role: _cr,
          confirmed_by_name: _cb,
          ...fallbackPayload
        } = insertPayload;
        ({ error: insertError } = await supabase.from('vendor_events').insert([fallbackPayload]));
      }
      if (insertError) throw insertError;

      if (activeInboxId && isAdmin) {
        try { await supabase.from('extraction_inbox').update({ status: 'published' }).eq('id', activeInboxId); } catch (_) {}
      }

      if (!isAdmin && f.joinNewsletter && f.email) {
        try {
          await subscribeReader({
            email: f.email,
            firstName: f.firstName,
            lastName: f.lastName,
            area: newsletterArea(payload.community)
          });
        } catch (subErr) {
          console.warn('Newsletter subscriber notice:', subErr);
        }
      }

      if (!isAdmin && f.email) {
        try {
          const sent = await sendSubmissionVerificationEmail({ contactEmail: f.email.trim(), id: payload.id, status: payload.status });
          setVerifyEmail(sent && sent.success
            ? { state: 'sent', text: '' }
            : { state: 'failed', text: await emailErrorText(sent && sent.error) });
        } catch (emailErr) {
          console.warn('Submission verification email notice:', emailErr);
          setVerifyEmail({ state: 'failed', text: '' });
        }
      }

      setSubmittedData(payload);
      if (onSaved) {
        onSaved(payload, {
          goal: activeKind,
          approvedNow: payload.status === 'approved',
          cleanImg: f.imageUrl || null,
        });
        return;
      }
      if (!isAdmin) {
        navigate('/advertise', {
          state: {
            submitted: {
              kind: activeKind,
              title: payload.title,
              businessName: payload.business_name,
              email: f.email.trim(),
              needsVerification: payload.status === 'pending_verification',
            },
          },
        });
      }
    } catch (err) {
      console.error(`${activeKind} submission error:`, err);
      fail(err.message || k.errorFallback);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelDuplicate = () => {
    setDuplicateWarning({ isOpen: false, matchedListing: null, matchReasons: [], score: 0, pendingPayload: null });
    setSubmitting(false);
  };

  const handleBypassDuplicate = async () => {
    if (!duplicateWarning.pendingPayload) return;
    const payload = {
      ...duplicateWarning.pendingPayload,
      is_suspected_duplicate: true,
      duplicate_match_id: duplicateWarning.matchedListing?.id || null,
      duplicate_score: duplicateWarning.score || null,
      duplicate_notes: (duplicateWarning.matchReasons || []).join('; ') || 'User bypassed duplicate warning'
    };
    setDuplicateWarning((prev) => ({ ...prev, isOpen: false }));
    await finalizeListingSubmission(payload);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const todayStr = getTorontoTodayMidnight().toISOString().split('T')[0];

    // 1. Edit existing submission / business / admin record
    if (isEdit && initialRow) {
      if (activeKind === 'business') {
        setSubmitting(true);
        try {
          const cleanLink = f.link.trim() ? normalizeLink(f.link.trim()) : '';
          if (!isAdmin && f.link.trim() && cleanLink === null) {
            setSubmitting(false);
            return fail('Please check the website link, for example https://yourbusiness.ca', 'link');
          }
          const cleanComm = (!f.community || f.community === 'All East Gwillimbury') ? 'East Gwillimbury' : f.community.trim();
          const menuObj = cleanMenuObject();
          if (embedRole === 'owner') {
            const changes = {
              location: String(f.location || '').trim(),
              community: cleanComm,
              phone: String(f.phone || '').trim(),
              link: cleanLink || '',
              contact_email: String(f.email || '').trim().toLowerCase(),
              notes: String(f.summary || '').trim(),
              hours: String(f.hours || '').trim(),
              special_notice: String(f.specialNotice || '').trim(),
              special_notice_expires_at: f.specialNotice.trim() ? (f.specialNoticeExpires || null) : null,
              image_url: f.imageUrl || '',
              image_expires_at: f.imageExpiresAt || null,
              default_image_url: f.defaultImageUrl || '',
              gallery_urls: Array.isArray(f.galleryUrls) ? f.galleryUrls.slice(0, 6) : [],
              menu_items: menuObj,
            };
            const { data: rpcRes, error: rpcErr } = await supabase.rpc('wg_submit_business_edit', {
              changes_input: changes,
              business_id_input: initialRow.id || null,
            });
            if (rpcErr || !rpcRes || !rpcRes.ok) {
              throw new Error((rpcRes && rpcRes.error) || (rpcErr && rpcErr.message) || 'Could not submit update.');
            }
            if (onSaved) onSaved(changes, { ownerPending: true });
            return;
          }
          if (isAdmin && initialRow.id) {
            const bizUpdates = {
              name: String(f.businessName || '').trim() || initialRow.name || 'Untitled Business',
              category: String(f.businessCategory || '').trim() || initialRow.category || 'Local Business',
              community: cleanComm,
              location: String(f.location || '').trim(),
              phone: String(f.phone || '').trim() || null,
              link: cleanLink || null,
              contact_email: String(f.email || '').trim().toLowerCase() || null,
              notes: String(f.summary || '').trim() || null,
              hours: String(f.hours || '').trim() || null,
              special_notice: String(f.specialNotice || '').trim() || null,
              special_notice_expires_at: f.specialNotice.trim() ? (f.specialNoticeExpires || null) : null,
              image_url: f.imageUrl || null,
              image_expires_at: f.imageExpiresAt || null,
              default_image_url: f.defaultImageUrl || null,
              gallery_urls: Array.isArray(f.galleryUrls) ? f.galleryUrls.slice(0, 6) : [],
              menu_items: menuObj,
              listing_type: f.listingType || initialRow.listing_type || 'business',
              status: f.adminStatus || initialRow.status || 'approved',
            };
            let { data: updated, error: updErr } = await supabase
              .from('directory_listings')
              .update(bizUpdates)
              .eq('id', initialRow.id)
              .select('*')
              .single();
            if (updErr && /(hours|special_notice|default_image_url|image_expires_at|menu_items|gallery_urls)/.test(updErr.message || '')) {
              const { hours: _h, special_notice: _sn, special_notice_expires_at: _sne, default_image_url: _di, image_expires_at: _ie, ...safeBiz } = bizUpdates;
              ({ data: updated, error: updErr } = await supabase.from('directory_listings').update(safeBiz).eq('id', initialRow.id).select('*').single());
            }
            if (updErr) throw updErr;
            if (onSaved) {
              onSaved(updated, {
                goal: 'business',
                approvedNow: Boolean(bizUpdates.status === 'approved' && initialRow.status !== 'approved'),
              });
            }
            return;
          }
        } catch (err) {
          console.error('Business edit error:', err);
          fail(err.message || k.errorFallback);
          return;
        } finally {
          setSubmitting(false);
        }
      }

      const sched = computeSchedule(activeKind, schedule, todayStr);
      if (!isAdmin) {
        if (!cleanTitle(f.title)) return fail('Please enter a title.', 'title');
        if (!String(f.businessName || '').trim()) return fail('Please enter the business or organization name.', 'businessName');
        if (sched.error) return fail(sched.error, 'schedule');
        if (!String(f.location || '').trim()) return fail('Please enter the location or street address.', 'location');
        if (!f.community) return fail('Please choose your community.', 'community');
        if (!String(f.summary || '').trim()) return fail('Please add a description.', 'summary');
      }
      if (!String(f.expiresAfter || '').trim()) {
        return fail('Please choose an expiry date (defaults to 90 days).', 'expiresAfter');
      }
      setSubmitting(true);
      try {
        const cleanLink = f.link.trim() ? normalizeLink(f.link) : '';
        if (!isAdmin && f.link.trim() && cleanLink === null) {
          setSubmitting(false);
          return fail('Please check the website link, for example https://yourbusiness.ca', 'link');
        }
        const origRawImg = String(initialRow.image_url || '');
        const origCleanImg = origRawImg.startsWith('pending:') ? origRawImg.slice(8) : origRawImg;
        const fullContactName = `${String(f.firstName || '').trim()} ${String(f.lastName || '').trim()}`.trim();
        const updates = {
          title: cleanTitle(f.title) || initialRow.title,
          business_name: String(f.businessName || '').trim() || initialRow.business_name,
          location: String(f.location || '').trim(),
          community: f.community === 'All East Gwillimbury' ? 'East Gwillimbury' : f.community,
          link: cleanLink || '',
          summary: String(f.summary || '').trim(),
          contact_name: fullContactName || initialRow.contact_name || '',
          contact_phone: String(f.phone || '').trim(),
          event_date_label: sched.label || initialRow.event_date_label,
          event_start_date: sched.startDate || initialRow.event_start_date,
          expires_after: String(f.expiresAfter).trim(),
          date_type: sched.dateType || initialRow.date_type,
          recurrence_rule: sched.recurrenceRule !== undefined ? sched.recurrenceRule : initialRow.recurrence_rule,
          confirmer_role: f.confirmerRole || null,
          confirmed_by_name: fullContactName || initialRow.confirmed_by_name || null,
          venue_name: String(f.venueName || '').trim() || null,
          venue_directory_listing_id: f.associateVenuePage ? (f.venueDirectoryListingId || null) : null,
        };
        if (activeKind === 'dining') updates.service_options = f.serviceOptions;
        if (activeKind === 'sale') {
          updates.price_text = String(f.priceText || '').trim();
          updates.sale_category = f.saleCategory;
        }
        if ((f.imageUrl || '') !== origCleanImg) {
          updates.image_url = cleanImageForDb(f.imageUrl, isAdmin) || null;
        }
        if (isAdmin) {
          updates.category = activeKind === 'dining' ? 'dining' : activeKind === 'sale' ? 'special_sale' : (f.eventCategory || null);
          updates.status = f.adminStatus || initialRow.status || 'approved';
          if (activeKind === 'event') updates.is_spotlight = Boolean(f.isSpotlight);
          if (matchedDirectoryBiz?.id) updates.directory_listing_id = matchedDirectoryBiz.id;
          if (Array.isArray(f.galleryUrls)) updates.gallery_urls = f.galleryUrls.slice(0, 6);
          updates.image_expires_at = f.imageExpiresAt || null;
          let { data: updated, error: updErr } = await supabase
            .from('vendor_events')
            .update(updates)
            .eq('id', initialRow.id)
            .select('*')
            .single();
          if (updErr && /(gallery_urls|directory_listing_id|image_expires_at|venue_name|venue_directory_listing_id|confirmer_role|confirmed_by_name)/.test(updErr.message || '')) {
            const {
              gallery_urls: _g,
              directory_listing_id: _d,
              image_expires_at: _e,
              venue_name: _vn,
              venue_directory_listing_id: _vd,
              confirmer_role: _cr,
              confirmed_by_name: _cb,
              ...safeUpdates
            } = updates;
            ({ data: updated, error: updErr } = await supabase.from('vendor_events').update(safeUpdates).eq('id', initialRow.id).select('*').single());
          }
          if (updErr) throw updErr;
          if (onSaved) {
            onSaved(updated, {
              goal: activeKind,
              approvedNow: Boolean(updates.status === 'approved' && initialRow.status !== 'approved'),
              cleanImg: f.imageUrl || null,
            });
          }
          return;
        }
        const { data: sessData } = await supabase.auth.getSession();
        const sessionEmail = String(sessData?.session?.user?.email || initialRow.submitter_email || '').trim().toLowerCase();
        const { data: rpcData, error: rpcErr } = await supabase.rpc('update_my_submission', {
          id_input: initialRow.id,
          email_input: sessionEmail,
          updates,
        });
        if (rpcErr || !rpcData || !rpcData.success) {
          throw new Error((rpcData && rpcData.error) || (rpcErr && rpcErr.message) || 'Could not save changes.');
        }
        if (initialRow.status === 'pending_verification' && sessionEmail) {
          try {
            await sendSubmissionVerificationEmail({ contactEmail: sessionEmail, id: initialRow.id, status: 'pending_verification' });
          } catch (_) {}
        }
        if (onSaved) onSaved({ ...initialRow, ...updates });
      } catch (err) {
        fail(err.message || 'Could not save changes. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 2. Business Page creation (Public or Admin)
    if (activeKind === 'business') {
      if (!isAdmin) {
        const fieldProblem = validateFields('business', f, { isAdmin: false });
        if (fieldProblem) return fail(fieldProblem.message, fieldProblem.field);
        if (exactBusinessMatch) {
          return fail(`"${exactBusinessMatch.name}" already exists in the directory. Open the existing page above to claim or update it.`, 'businessName');
        }
      }
      const cleanName = String(f.businessName || '').trim() || 'Untitled Business';
      const cleanCat = String(f.businessCategory || '').trim() || 'Local Business';
      const cleanComm = (!f.community || f.community === 'All East Gwillimbury') ? (isAdmin ? 'Holland Landing' : 'East Gwillimbury') : f.community.trim();
      const cleanLoc = String(f.location || '').trim();
      const cleanLink = f.link.trim() ? normalizeLink(f.link.trim()) : '';
      if (!isAdmin && cleanLink && /^https?:\/\/(www\.)?welcomeeg\.ca(\/|$)/i.test(cleanLink)) {
        return fail('Please enter your own business website URL (or leave Website blank).', 'link');
      }

      setSubmitting(true);
      try {
        if (isAdmin) {
          const isBlankName = !String(f.businessName || '').trim();
          const slug = generateSlug(cleanName, cleanComm) + (isBlankName ? `-${Date.now().toString(36).slice(-5)}` : '');
          const menuObj = cleanMenuObject();
          const bizPayload = {
            name: cleanName,
            slug,
            category: cleanCat,
            community: cleanComm,
            location: cleanLoc,
            phone: String(f.phone || '').trim() || null,
            link: cleanLink || null,
            contact_email: String(f.email || '').trim().toLowerCase() || null,
            notes: String(f.summary || '').trim() || null,
            hours: String(f.hours || '').trim() || null,
            special_notice: String(f.specialNotice || '').trim() || null,
            special_notice_expires_at: f.specialNotice.trim() ? (f.specialNoticeExpires || null) : null,
            image_url: f.imageUrl || null,
            image_expires_at: f.imageExpiresAt || null,
            default_image_url: f.defaultImageUrl || null,
            gallery_urls: Array.isArray(f.galleryUrls) && f.galleryUrls.length ? f.galleryUrls.slice(0, 6) : [],
            menu_items: menuObj,
            listing_type: f.listingType || 'business',
            source: 'curated',
            status: f.adminStatus || 'approved',
          };
          let { data: created, error: insErr } = await supabase.from('directory_listings').insert([bizPayload]).select('id, name, slug').single();
          if (insErr && /23505|duplicate key.*slug/i.test(insErr.message || insErr.code || '')) {
            bizPayload.slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
            ({ data: created, error: insErr } = await supabase.from('directory_listings').insert([bizPayload]).select('id, name, slug').single());
          }
          if (insErr && /(hours|special_notice|default_image_url|image_expires_at|menu_items|gallery_urls)/.test(insErr.message || '')) {
            const { hours: _h, special_notice: _sn, special_notice_expires_at: _sne, default_image_url: _di, image_expires_at: _ie, ...safeBiz } = bizPayload;
            ({ data: created, error: insErr } = await supabase.from('directory_listings').insert([safeBiz]).select('id, name, slug').single());
          }
          if (insErr) throw insErr;
          if (activeInboxId) {
            try { await supabase.from('extraction_inbox').update({ status: 'published' }).eq('id', activeInboxId); } catch (_) {}
          }
          setSubmittedData({ id: created?.id, title: cleanName, business_name: cleanName, slug: created?.slug, community: cleanComm, location: cleanLoc, status: bizPayload.status, isBusiness: true });
          if (onSaved) onSaved(created, { goal: 'business', approvedNow: bizPayload.status === 'approved', cleanImg: f.imageUrl || null });
        } else {
          const extraLines = [String(f.summary || '').trim()];
          if (String(f.hours || '').trim()) extraLines.push(`Hours: ${String(f.hours).trim()}`);
          if (String(f.specialNotice || '').trim()) extraLines.push(`Special Notice: ${String(f.specialNotice).trim()}`);
          if (f.serviceOptions.length) extraLines.push(`Services: ${f.serviceOptions.join(', ')}`);
          const menuTextSummary = (f.menuSections || [])
            .map((s) => [String(s.name || '').trim(), String(s.raw_text || '').trim()].filter(Boolean).join('\n'))
            .filter(Boolean)
            .join('\n\n');
          if (menuTextSummary) extraLines.push(`Menu:\n${menuTextSummary}`);
          const { data, error: rpcErr } = await supabase.rpc('wg_submit_business_listing', {
            p_name: cleanName,
            p_category: cleanCat,
            p_community: cleanComm,
            p_location: cleanLoc,
            p_phone: String(f.phone || '').trim() || null,
            p_link: cleanLink || null,
            p_contact_email: String(f.email || '').trim().toLowerCase(),
            p_notes: extraLines.filter(Boolean).join('\n\n'),
          });
          if (rpcErr) throw rpcErr;
          if (data && data.duplicate) {
            fail(`"${data.existing_name}" already exists in our directory. Please claim or update the existing listing instead.`, 'businessName');
            return;
          }
          if (!data || !data.ok) {
            throw new Error((data && data.error) || 'Could not submit business listing. Please try again.');
          }
          if (f.joinNewsletter && f.email) {
            try {
              await subscribeReader({ email: f.email, firstName: f.firstName, lastName: f.lastName, area: newsletterArea(cleanComm) });
            } catch (_) {}
          }
          setSubmittedData({ id: data.id, title: cleanName, business_name: cleanName, slug: data.slug || '', community: cleanComm, location: cleanLoc, status: 'pending', isBusiness: true });
          navigate('/advertise', {
            state: {
              submitted: {
                kind: 'business',
                title: cleanName,
                businessName: cleanName,
                category: cleanCat,
                community: cleanComm,
                email: f.email.trim().toLowerCase(),
                needsVerification: false,
              },
            },
          });
        }
      } catch (err) {
        console.error('Business submission error:', err);
        fail(err.message || k.errorFallback);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 3. Event / Dining / Sale creation (Public or Admin)
    const fieldProblem = validateFields(activeKind, f, { isAdmin });
    const preSchedule = ['title', 'businessName', 'category', 'priceText'];
    if (fieldProblem && preSchedule.includes(fieldProblem.field)) return fail(fieldProblem.message, fieldProblem.field);
    let sched = computeSchedule(activeKind, schedule, todayStr);
    if (!isAdmin) {
      if (sched.error) return fail(sched.error, 'schedule');
      if (!sched.startDate) return fail('Please choose the date.', 'schedule');
      if (fieldProblem) return fail(fieldProblem.message, fieldProblem.field);
    } else if (sched.error || !sched.startDate) {
      sched = {
        dateType: schedule.dateType || 'one_time',
        startDate: schedule.singleDate || schedule.rangeStartDate || null,
        expiresAfter: schedule.rangeEndDate || schedule.singleDate || null,
        label: 'TBA',
        recurrenceRule: null,
      };
    }

    if (!String(f.expiresAfter || '').trim()) {
      return fail('Please choose an expiry date (defaults to 90 days).', 'expiresAfter');
    }
    sched = {
      ...sched,
      expiresAfter: String(f.expiresAfter).trim(),
    };

    setSubmitting(true);
    try {
      const isBlankTitle = !cleanTitle(f.title);
      const safeTitle = cleanTitle(f.title) || 'Untitled Listing';
      const safeBiz = String(f.businessName || '').trim();
      const baseSlug = activeKind === 'event'
        ? generateSlug(safeTitle, f.community || f.location || 'east-gwillimbury')
        : generateSlug(safeTitle, safeBiz || 'east-gwillimbury');
      const slug = isBlankTitle ? `${baseSlug}-${Date.now().toString(36).slice(-5)}` : baseSlug;
      const id = newId();
      const status = isAdmin ? (f.adminStatus || 'approved') : await getInitialSubmissionStatus(f.email);
      const safeFields = isAdmin
        ? {
            ...f,
            title: safeTitle,
            businessName: safeBiz,
            email: String(f.email || adminEmail || 'admin@welcomeeg.ca').trim(),
            firstName: String(f.firstName || 'Admin').trim(),
            lastName: String(f.lastName || '').trim(),
            location: String(f.location || 'East Gwillimbury, ON').trim(),
            summary: String(f.summary || '').trim(),
          }
        : f;
      const payload = buildPayload({ kind: activeKind, id, status, slug, fields: safeFields, schedule: sched });
      payload.image_url = cleanImageForDb(f.imageUrl, isAdmin);
      if (f.imageExpiresAt) payload.image_expires_at = f.imageExpiresAt;
      if (isAdmin && activeKind === 'event' && f.isSpotlight) payload.is_spotlight = true;
      if (matchedDirectoryBiz && matchedDirectoryBiz.id) {
        payload.directory_listing_id = matchedDirectoryBiz.id;
      } else if (initialRow?.directory_listing_id) {
        payload.directory_listing_id = initialRow.directory_listing_id;
      }
      if (Array.isArray(f.galleryUrls) && f.galleryUrls.length) {
        payload.gallery_urls = f.galleryUrls.slice(0, 6);
      }

      if (!isAdmin) {
        try {
          const checkParams = buildDuplicateCheckParams(activeKind, f, sched);
          const { data: dupData, error: dupErr } = await supabase.rpc('wg_check_listing_duplicate', checkParams);
          if (!dupErr && dupData && dupData.has_duplicate && Number(dupData.score || 0) > 20) {
            setInlineDupWarning({
              matchedListing: dupData.matched_listing,
              reasons: dupData.reasons || [],
              score: Number(dupData.score || 0),
            });
            setSubmitting(false);
            setDuplicateWarning({
              isOpen: true,
              matchedListing: dupData.matched_listing,
              matchReasons: dupData.reasons || [],
              score: Number(dupData.score || 0),
              pendingPayload: payload
            });
            return;
          }
        } catch (dupCheckErr) {
          console.warn('Duplicate pre-check notice:', dupCheckErr);
        }
      }

      await finalizeListingSubmission(payload);
    } catch (err) {
      console.error(`${activeKind} submission error:`, err);
      fail(err.message || k.errorFallback);
      setSubmitting(false);
    }
  };

  const handleAnother = () => {
    setF((prev) => ({
      ...emptyFields(),
      firstName: prev.firstName,
      lastName: prev.lastName,
      email: prev.email,
      phone: prev.phone,
      location: prev.location,
      community: prev.community,
      businessName: activeKind === 'event' ? '' : prev.businessName
    }));
    setSchedule(emptySchedule(activeKind));
    setError(null);
    setAiFilledKeys(new Set());
    setMenuOpen(false);
    setPhotosOpen(false);
    setSubmitting(false);
    setSubmittedData(null);
    setVerifyEmail({ state: null, text: '' });
  };

  const errField = error && error.field;
  const BusinessIcon = k.BusinessIcon;
  const BadgeIcon = k.BadgeIcon;

  const formContent = submittedData ? (
    <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 md:p-12 shadow-lg text-left">
      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-3xl font-black mx-auto mb-4">
        &#10003;
      </div>
      <h2 className="text-2xl font-black text-gray-900 mb-2 text-center">
        {k.successHeading}{submittedData.status === 'pending_verification' ? ' Please Check Your Email' : ''}
      </h2>
      <p className="text-gray-700 text-base mb-4 leading-relaxed break-words">
        {isAdmin ? (
          <>Saved <strong className="text-gray-900">&ldquo;{submittedData.title}&rdquo;</strong> ({submittedData.status}). You can view it live or edit details again anytime.</>
        ) : (
          <>Thank you, <strong>{submittedData.contact_name || f.firstName}</strong>. Your {k.successNoun} <strong className="text-gray-900">&ldquo;{submittedData.title}&rdquo;</strong> has been received by Welcome East Gwillimbury.</>
        )}
      </p>

      {!isAdmin && !submittedData.isBusiness && (
        <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-left text-sm mb-6 break-words">
          {submittedData.status === 'pending_verification' ? (
            <>
              <p className="font-bold text-blue-900 mb-1">&#9993; Action Required: Confirm Email Address</p>
              <p className="text-blue-800 leading-relaxed">
                {verifyEmail.state === 'failed'
                  ? <>We could not send the confirmation email to <strong>{submittedData.submitter_email}</strong>{verifyEmail.text ? <> ({verifyEmail.text})</> : null}. Please use the button below to try again.</>
                  : <>We have sent a secure confirmation email to <strong>{submittedData.submitter_email}</strong>.</>}
                {' '}Your submission is <strong>not complete</strong> until you click the link in that email.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={resendConfirmation}
                  disabled={verifyEmail.state === 'sending'}
                  className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-black transition-colors"
                >
                  {verifyEmail.state === 'sending' ? 'Sending...' : 'Resend confirmation email'}
                </button>
              </div>
              {verifyEmail.state === 'resent' && <p className="mt-2 font-bold text-emerald-800">&#10003; A new confirmation email is on its way.</p>}
              {verifyEmail.state === 'failed' && verifyEmail.text && verifyEmail.resendTried && <p className="mt-2 font-bold text-rose-700">{verifyEmail.text}</p>}
            </>
          ) : (
            <p className="font-bold text-blue-900">&#10003; Sent to our editors — no extra confirmation email needed.</p>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
        {submittedData.isBusiness && submittedData.slug ? (
          <Link
            to={`/businesses/${submittedData.slug}`}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#00008b] text-white text-sm font-black hover:bg-blue-900 transition-colors shadow-md"
          >
            View Business Page &rarr;
          </Link>
        ) : (
          <>
            {(submittedData.slug || submittedData.id) && (
              <Link
                to={`/${activeKind === 'dining' ? 'dining' : activeKind === 'sale' ? 'sales' : 'events'}/${submittedData.slug || submittedData.id}`}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-xl bg-emerald-700 text-white text-sm font-black hover:bg-emerald-800 transition-colors shadow-md"
              >
                {submittedData.status === 'approved' ? 'View Live Post →' : 'Preview Public Link →'}
              </Link>
            )}
            <a
              href={isAdmin ? '/staff/admin-approvals.html' : `/my-submissions?email=${encodeURIComponent(submittedData.submitter_email || '')}`}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#00008b] text-white text-sm font-black hover:bg-blue-900 transition-colors shadow-md"
            >
              {isAdmin ? 'Open Approvals Queue →' : 'Open Submitter Dashboard →'}
            </a>
          </>
        )}
        <button
          type="button"
          onClick={handleAnother}
          className="w-full sm:w-auto min-h-[44px] px-6 py-3 rounded-xl border border-gray-300 text-gray-800 text-sm font-bold hover:bg-gray-50 transition-colors text-center"
        >
          {k.anotherLabel}
        </button>
      </div>
    </div>
  ) : (
    <form onSubmit={handleSubmit} noValidate className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-7 shadow-sm space-y-6 text-left min-w-0">
      {/* Top Progress Bar */}
      <GuidedProgressBar
        sections={progressSections}
        sectionStats={guided.sectionStats}
        remainingCount={guided.remainingCount}
        isAdmin={isAdmin}
      />

      {/* Absorbed Snap & Read Auto-Fill (No Standalone Tool) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/80 border-2 border-blue-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-black uppercase tracking-wider text-[#00008b] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Snap &amp; Read Auto-Fill (Optional)</span>
            </p>
            <p className="text-sm text-slate-700 font-medium mt-0.5 leading-snug">
              Pick what you are posting, then snap a photo/flyer{isAdmin ? '/PDF' : ''} or paste a web page link to pre-fill the form.
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-white border border-blue-200 p-1 gap-1 shrink-0 self-start sm:self-auto" role="tablist" aria-label="Auto-fill method">
            <button
              type="button"
              role="tab"
              aria-selected={autoFillMode === 'photo'}
              onClick={() => setAutoFillMode('photo')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                autoFillMode === 'photo' ? 'bg-[#00008b] text-white' : 'text-slate-700 hover:bg-blue-50'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Photo / Flyer</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={autoFillMode === 'url'}
              onClick={() => setAutoFillMode('url')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                autoFillMode === 'url' ? 'bg-[#00008b] text-white' : 'text-slate-700 hover:bg-blue-50'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add by URL</span>
            </button>
          </div>
        </div>

        {autoFillMode === 'photo' ? (
          <div className="flex flex-wrap gap-2">
            <input
              ref={snapFileRef}
              type="file"
              accept={isAdmin ? 'image/jpeg,image/png,image/webp,image/*,application/pdf,.pdf' : 'image/jpeg,image/png,image/webp,image/*'}
              onChange={handleSnapFileSelect}
              disabled={submitting || snapReading}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => snapFileRef.current?.click()}
              disabled={submitting || snapReading}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-black inline-flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
            >
              {snapReading ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <Camera className="w-4 h-4 shrink-0" />}
              <span>{snapReading ? 'Reading Upload...' : 'Snap / Upload to Auto-Fill'}</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={loadAdminInbox}
                disabled={submitting || snapReading}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-blue-300 hover:bg-blue-100 text-[#00008b] text-sm font-black inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Inbox className="w-4 h-4 shrink-0" />
                <span>Email Inbox</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              inputMode="url"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://example.com/event-or-business-page"
              aria-label="Web page URL to import"
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-blue-300 bg-white text-base text-slate-900 focus:outline-none focus:border-[#00008b]"
            />
            <button
              type="button"
              onClick={runUrlImport}
              disabled={submitting || importingUrl}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-black inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              {importingUrl ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <Link2 className="w-4 h-4 shrink-0" />}
              <span>{importingUrl ? 'Reading Page...' : 'Read URL & Auto-Fill'}</span>
            </button>
          </div>
        )}

        {!isEdit && (
          <div>
            <span className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5">
              Before uploading, what is this?
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Expected upload category">
              {GOAL_TABS.map(({ id, label, Icon }) => {
                const active = activeKind === id;
                return (
                  <button
                    key={`snap-kind-${id}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveKind(id);
                      setError(null);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#00008b] border-[#00008b] text-white shadow-sm'
                        : 'bg-white border-blue-200 text-slate-800 hover:bg-blue-100/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isAdmin && inboxOpen && (
          <div className="p-3 rounded-xl bg-white border border-blue-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                Emailed Flyers &amp; Menus (submission@welcomeeg.ca)
              </span>
              <button type="button" onClick={() => setInboxOpen(false)} className="text-xs font-bold text-slate-500 hover:text-slate-900 px-2 py-1">Hide</button>
            </div>
            {inboxLoading ? (
              <p className="text-sm text-slate-600">Loading inbox...</p>
            ) : inboxItems.length === 0 ? (
              <p className="text-sm text-slate-600">No pending emailed flyers or menus right now.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {inboxItems.map((row) => (
                  <div key={row.id} className="p-2.5 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{row.subject || 'Emailed Flyer / Menu'}</p>
                      <p className="text-xs text-slate-600">From: {row.sender_email || 'upload'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => readInboxItem(row)}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black"
                    >
                      Read &amp; Auto-Fill
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {snapFeedback && (
          <div
            role="status"
            aria-live="polite"
            className={`p-3 rounded-xl text-sm font-bold border space-y-2 ${
              snapFeedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <p>{snapFeedback.text}</p>
            {snapFeedback.suggestedKind && !isEdit && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextKind = snapFeedback.suggestedKind;
                    setActiveKind(nextKind);
                    setError(null);
                    setSnapFeedback((prev) => {
                      if (!prev) return null;
                      const note = prev.dateConfirmNote ? ` ${prev.dateConfirmNote}` : '';
                      return {
                        ...prev,
                        ok: !prev.dateConfirmNote,
                        suggestedKind: null,
                        text: `Switched category to ${GOAL_TABS.find((t) => t.id === nextKind)?.label || nextKind}.${note}`,
                      };
                    });
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-xs sm:text-sm font-black cursor-pointer"
                >
                  Switch to {GOAL_TABS.find((t) => t.id === snapFeedback.suggestedKind)?.label || snapFeedback.suggestedKind}
                </button>
                <button
                  type="button"
                  onClick={() => setSnapFeedback((prev) => {
                    if (!prev) return null;
                    const note = prev.dateConfirmNote ? ` ${prev.dateConfirmNote}` : '';
                    return {
                      ...prev,
                      ok: !prev.dateConfirmNote,
                      suggestedKind: null,
                      text: `Keeping ${GOAL_TABS.find((t) => t.id === activeKind)?.label || activeKind}.${note}`,
                    };
                  })}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Keep {GOAL_TABS.find((t) => t.id === activeKind)?.label || activeKind}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 1: BASICS */}
      <GuidedSection
        id={`${activeKind}-sec-basics`}
        stepNumber={1}
        title="Basics"
        subtitle="Pick what you are posting and connect it to the business or organization."
        stat={guided.sectionStats.basics}
        isAdmin={isAdmin}
      >
        {/* Goal Switcher (identical form, only minimum * marks change) */}
        {!isEdit && (
          <div>
            <span className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-2">Form Goal</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Form Goal">
              {GOAL_TABS.map(({ id, label, Icon }) => {
                const active = activeKind === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveKind(id);
                      setError(null);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#00008b] border-[#00008b] text-white shadow-sm'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 1. Title / Headline */}
        <GuidedField
          htmlFor={`${activeKind}-title`}
          label={k.titleLabel}
          fieldState={guided.fieldStates.title}
          required={isFieldRequired(activeKind, 'title', isAdmin)}
          isAdmin={isAdmin}
          error={errField === 'title' ? error?.message : null}
        >
          <input
            id={`${activeKind}-title`}
            type="text"
            required={isFieldRequired(activeKind, 'title', isAdmin)}
            value={f.title}
            onChange={onInput('title')}
            onBlur={() => setF((prev) => ({ ...prev, title: cleanTitle(prev.title) }))}
            placeholder={k.titlePlaceholder}
            className={INPUT}
          />
        </GuidedField>

        {/* 2. Business / Organization Name (with live directory search & duplicate check) */}
        <GuidedField
          htmlFor={`${activeKind}-business`}
          label={k.businessLabel}
          fieldState={guided.fieldStates.businessName}
          required={isFieldRequired(activeKind, 'businessName', isAdmin)}
          isAdmin={isAdmin}
          error={errField === 'businessName' ? error?.message : null}
        >
          {inlineDupWarning && inlineDupWarning.score > 20 && (
            <div className="mb-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="leading-snug">
                <strong>Possible Duplicate ({inlineDupWarning.score}% match):</strong>{' '}
                {inlineDupWarning.matchedListing?.title || inlineDupWarning.matchedListing?.name || 'An existing listing'} may already cover this.{' '}
                {(inlineDupWarning.reasons || []).join(' ')}
              </p>
            </div>
          )}
          <div className="relative">
            <BusinessIcon className={ICON} />
            <input
              id={`${activeKind}-business`}
              type="text"
              required={isFieldRequired(activeKind, 'businessName', isAdmin)}
              list={`${activeKind}-directory-businesses`}
              value={f.businessName}
              onChange={onBusinessNameChange}
              placeholder={k.businessPlaceholder}
              className={ICON_INPUT}
            />
            <datalist id={`${activeKind}-directory-businesses`}>
              {directoryBusinesses.map((b) => (
                <option key={b.id} value={b.name} />
              ))}
            </datalist>
          </div>
          {matchedDirectoryBiz && (
            <div className="mt-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                &#10003; Connected to existing Business Directory listing ({matchedDirectoryBiz.name}).
              </span>
              {matchedDirectoryBiz.slug && (
                <Link
                  to={`/businesses/${matchedDirectoryBiz.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline text-[#00008b] font-black"
                >
                  <span>View Business Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          )}
          {!matchedDirectoryBiz && similarDirectoryMatches.length > 0 && (
            <div role="alert" className="mt-2.5 p-3.5 rounded-xl bg-amber-50 border-2 border-amber-400 text-amber-950 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-sm font-bold leading-snug">
                  Existing Business Found — Select your existing business below to connect directly to its page:
                </p>
              </div>
              <div className="space-y-2">
                {similarDirectoryMatches.map((b) => (
                  <div key={b.id} className="p-2.5 rounded-lg bg-white border border-amber-300 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block font-black text-sm text-gray-900">{b.name}</span>
                      <span className="block text-xs text-gray-600">{[b.community, b.location].filter(Boolean).join(' · ')}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeKind === 'business' && isAdmin && b.id && (
                        <button
                          type="button"
                          onClick={() => {
                            const ret = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/staff/businesses.html';
                            navigate(`/submission?tab=business&workspace=1&mode=edit&role=admin&id=${encodeURIComponent(b.id)}&return=${encodeURIComponent(ret)}`);
                          }}
                          className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-lg bg-[#00008b] hover:bg-blue-900 text-white text-sm font-black transition-colors cursor-pointer"
                        >
                          Edit Business
                        </button>
                      )}
                      {activeKind !== 'business' && (
                        <button
                          type="button"
                          onClick={() => attachExistingBusiness(b)}
                          className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-lg bg-[#00008b] hover:bg-blue-900 text-white text-sm font-black transition-colors"
                        >
                          Use Existing Business
                        </button>
                      )}
                      {b.slug && (
                        <Link
                          to={`/businesses/${b.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-2 rounded-lg border border-amber-400 bg-amber-100 hover:bg-amber-200 text-amber-950 text-sm font-bold transition-colors"
                        >
                          <span>Open Existing Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GuidedField>

        {/* 3. Category & Price / Deal (identical slot across all goals; * shifts by goal) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <GuidedField
            htmlFor={`${activeKind}-category`}
            label="Category"
            fieldState={guided.fieldStates.category}
            required={isFieldRequired(activeKind, 'category', isAdmin)}
            isAdmin={isAdmin}
            error={errField === 'category' ? error?.message : null}
          >
            {activeKind === 'event' ? (
              <select id="event-category" required={!isAdmin} value={f.eventCategory} onChange={onInput('eventCategory')} className={INPUT}>
                <option value="" disabled={!isAdmin}>{isAdmin ? 'Optional — choose a category…' : 'Choose a category…'}</option>
                {EVENT_CATEGORIES.map((cat) => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
              </select>
            ) : activeKind === 'sale' ? (
              <select id="sale-category" required={!isAdmin} value={f.saleCategory} onChange={onInput('saleCategory')} className={INPUT}>
                <option value="" disabled={!isAdmin}>{isAdmin ? 'Optional — choose a category…' : 'Choose a category…'}</option>
                {SALE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            ) : activeKind === 'business' ? (
              <select id="business-category" required={!isAdmin} value={f.businessCategory} onChange={onInput('businessCategory')} className={INPUT}>
                <option value="" disabled={!isAdmin}>{isAdmin ? 'Optional — choose a business category…' : 'Choose a business category…'}</option>
                {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            ) : (
              <input
                id="dining-category"
                type="text"
                readOnly
                value="Dining & Food Special"
                className={`${INPUT} bg-slate-50 text-slate-600`}
              />
            )}
          </GuidedField>

          <GuidedField
            htmlFor={`${activeKind}-price-text`}
            label={activeKind === 'sale' ? 'Discount / Deal Text' : 'Discount / Price / Deal'}
            fieldState={guided.fieldStates.priceText}
            required={isFieldRequired(activeKind, 'priceText', isAdmin)}
            isAdmin={isAdmin}
            error={errField === 'priceText' ? error?.message : null}
          >
            <div className="relative">
              <Tag className={ICON} />
              <input
                id={`${activeKind}-price-text`}
                type="text"
                required={isFieldRequired(activeKind, 'priceText', isAdmin)}
                value={f.priceText}
                onChange={onInput('priceText')}
                placeholder="e.g. 20% Off, Free Admission, $14.99 Special"
                className={ICON_INPUT}
              />
            </div>
          </GuidedField>
        </div>
      </GuidedSection>

      {/* SECTION 2: WHEN & WHERE */}
      <GuidedSection
        id={`${activeKind}-sec-when-where`}
        stepNumber={2}
        title="When & Where"
        subtitle="Dates, hours, street address, and community area."
        stat={guided.sectionStats.when_where}
        isAdmin={isAdmin}
      >
        {activeKind === 'business' ? (
          <div className="space-y-4">
            <GuidedField
              htmlFor="business-hours"
              label="Regular Hours"
              fieldState={guided.fieldStates.hours}
              required={false}
              isAdmin={isAdmin}
            >
              <div className="relative">
                <Clock className={ICON} />
                <input
                  id="business-hours"
                  type="text"
                  value={f.hours}
                  onChange={onInput('hours')}
                  placeholder="e.g. Mon–Sat 9:00 AM – 6:00 PM"
                  className={ICON_INPUT}
                />
              </div>
            </GuidedField>
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
              <GuidedField
                htmlFor="business-special-notice"
                label="Special Hours / Holiday Notice"
                fieldState={guided.fieldStates.specialNotice}
                required={false}
                isAdmin={isAdmin}
                hint="Auto-hides after the expiry date without overwriting your permanent About text."
              >
                <textarea
                  id="business-special-notice"
                  rows={2}
                  value={f.specialNotice}
                  onChange={onInput('specialNotice')}
                  placeholder="e.g. Holiday Hours: Dec 24 open 9 AM – 2 PM, closed Dec 25."
                  className={INPUT}
                />
              </GuidedField>
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="business-notice-expires" className="text-xs font-black uppercase tracking-wider text-amber-950">
                  Notice Expiry Date (Optional)
                </label>
                <input
                  id="business-notice-expires"
                  type="date"
                  value={f.specialNoticeExpires}
                  onChange={onInput('specialNoticeExpires')}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm font-semibold text-gray-900"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <GuidedField
              fieldState={guided.fieldStates.schedule}
              required={isFieldRequired(activeKind, 'schedule', isAdmin)}
              isAdmin={isAdmin}
              error={errField === 'schedule' ? error?.message : null}
            >
              <SchedulePicker
                kind={activeKind}
                value={schedule}
                onChange={(next) => {
                  markUserEdited('schedule');
                  setSchedule(next);
                }}
                idPrefix={`${activeKind}-sched`}
              />
            </GuidedField>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3">
              {isEdit && initialRow && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold text-slate-600 pb-2 border-b border-slate-200">
                  <span>Added: <strong className="text-slate-900">{fmtMetaDate(initialRow.created_at)}</strong></span>
                  <span>Last Updated: <strong className="text-slate-900">{fmtMetaDate(initialRow.updated_at || initialRow.created_at)}</strong></span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label htmlFor={`${activeKind}-expires-after`} className="block text-xs font-black uppercase tracking-wider text-gray-800 mb-1.5">
                    Expiry Date <span className="text-rose-600">*</span>{' '}
                    <span className="text-gray-500 font-normal normal-case">(Required — defaults to 90 days, editable to any date)</span>
                  </label>
                  <input
                    id={`${activeKind}-expires-after`}
                    type="date"
                    required
                    value={f.expiresAfter}
                    onChange={onInput('expiresAfter')}
                    className={INPUT}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => set('expiresAfter')(defaultExpiry90Days())}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-black text-slate-800 shrink-0 cursor-pointer"
                >
                  Reset to +90 Days
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <GuidedField
            htmlFor={`${activeKind}-location`}
            label={k.locationLabel}
            fieldState={guided.fieldStates.location}
            required={isFieldRequired(activeKind, 'location', isAdmin)}
            isAdmin={isAdmin}
            error={errField === 'location' ? error?.message : null}
          >
            <div className="relative">
              <MapPin className={ICON} />
              <input
                id={`${activeKind}-location`}
                type="text"
                required={isFieldRequired(activeKind, 'location', isAdmin)}
                value={f.location}
                onChange={onInput('location')}
                placeholder={k.locationPlaceholder}
                className={ICON_INPUT}
              />
            </div>
          </GuidedField>

          <GuidedField
            htmlFor={`${activeKind}-community`}
            label="Community Area"
            fieldState={guided.fieldStates.community}
            required={isFieldRequired(activeKind, 'community', isAdmin)}
            isAdmin={isAdmin}
            error={errField === 'community' ? error?.message : null}
          >
            <select
              id={`${activeKind}-community`}
              required={isFieldRequired(activeKind, 'community', isAdmin)}
              value={f.community}
              onChange={onInput('community')}
              className={INPUT}
            >
              <option value="" disabled>Choose your community…</option>
              {COMMUNITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </GuidedField>
        </div>
      </GuidedSection>

      {/* SECTION 3: DETAILS & MENU */}
      <GuidedSection
        id={`${activeKind}-sec-details`}
        stepNumber={3}
        title="Details & Menu"
        subtitle="What visitors need to know, website link, service options, and optional copy/paste menu."
        stat={guided.sectionStats.details}
        isAdmin={isAdmin}
      >
        <GuidedField
          htmlFor={`${activeKind}-link`}
          label="Website Link"
          fieldState={guided.fieldStates.link}
          required={false}
          isAdmin={isAdmin}
          error={errField === 'link' ? error?.message : null}
        >
          <div className="relative">
            <ExternalLink className={ICON} />
            <input
              id={`${activeKind}-link`}
              type="text"
              inputMode="url"
              autoComplete="url"
              value={f.link}
              onChange={onInput('link')}
              placeholder={k.linkPlaceholder}
              className={ICON_INPUT}
            />
          </div>
        </GuidedField>

        <GuidedField
          htmlFor={`${activeKind}-summary`}
          label={k.descriptionLabel}
          fieldState={guided.fieldStates.summary}
          required={isFieldRequired(activeKind, 'summary', isAdmin)}
          isAdmin={isAdmin}
          error={errField === 'summary' ? error?.message : null}
        >
          <textarea
            id={`${activeKind}-summary`}
            required={isFieldRequired(activeKind, 'summary', isAdmin)}
            rows={4}
            value={f.summary}
            onChange={onInput('summary')}
            placeholder={k.descriptionPlaceholder}
            className={INPUT}
          />
        </GuidedField>

        {/* Service Options (identical optional row across all goals) */}
        <fieldset className="min-w-0">
          <legend className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-2">
            Service Options <span className="text-gray-500 font-normal normal-case tracking-normal">(Optional)</span>
          </legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {DINING_SERVICE_OPTIONS.map((opt) => (
              <label key={opt} className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-sm font-bold text-gray-900">
                <input
                  type="checkbox"
                  checked={f.serviceOptions.includes(opt)}
                  onChange={() => toggleService(opt)}
                  className="w-5 h-5 rounded border-gray-300 text-[#00008b] focus:ring-[#00008b]"
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Collapsed Optional Menu & Price List Builder (auto-expands on Snap & Read menu) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left text-sm font-black text-slate-900 cursor-pointer"
          >
            <span>
              {menuOpen ? '− Hide Menu & Price List (Optional)' : '＋ Add Menu & Price List (Optional)'}
              {(f.menuSections || []).length > 0 && ` (${f.menuSections.length} section${f.menuSections.length === 1 ? '' : 's'})`}
            </span>
            <span className="text-xs font-bold text-slate-500">Copy / Paste Accordion</span>
          </button>

          {menuOpen && (
            <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
              <p className="text-xs text-slate-600 font-medium">
                Add titled menu sections (e.g. Breakfast, Dinner, Drinks) and paste text directly — or use Snap &amp; Read above to auto-fill.
              </p>
              {(f.menuSections || []).map((sec, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Menu section ${idx + 1} title`}
                      value={sec.name || ''}
                      onChange={(e) => updateMenuSection(idx, 'name', e.target.value)}
                      placeholder="Section title (e.g. Breakfast, Mains, Specials)"
                      className={INPUT}
                    />
                    <button
                      type="button"
                      onClick={() => removeMenuSection(idx)}
                      aria-label="Remove section"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    aria-label={`Menu section ${idx + 1} items and prices`}
                    value={sec.raw_text || ''}
                    onChange={(e) => updateMenuSection(idx, 'raw_text', e.target.value)}
                    placeholder="Paste menu items and prices here (one per line)..."
                    className={INPUT}
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={addMenuSection}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Menu Section</span>
              </button>
            </div>
          )}
        </div>
      </GuidedSection>

      {/* SECTION 4: PHOTOS (Collapsed Optional Card; Auto-Expands on Snap & Read) */}
      <GuidedSection
        id={`${activeKind}-sec-photos`}
        stepNumber={4}
        title="Photos"
        subtitle="Sortable photo gallery (up to 7 photos). Position #1 is the Primary Display Image."
        stat={guided.sectionStats.photos}
        isAdmin={isAdmin}
        collapsible
        open={photosOpen}
        onToggle={setPhotosOpen}
        collapsedLabel={`＋ Add Photos (Optional)${(() => {
          const cnt = [f.imageUrl, ...(Array.isArray(f.galleryUrls) ? f.galleryUrls : [])].filter(Boolean).length;
          return cnt > 0 ? ` — ${cnt} photo${cnt === 1 ? '' : 's'} attached` : '';
        })()}`}
      >
        <ImageUpload
          value={f.imageUrl}
          onChange={(v) => {
            set('imageUrl')(v);
            setPhotoSavedMsg('');
            if (v) setPhotosOpen(true);
          }}
          label={`Photos — ${k.photoLabel}`}
          galleryValue={f.galleryUrls || []}
          onGalleryChange={set('galleryUrls')}
          onAllPhotosChange={(primary, rest) => {
            setF((prev) => ({ ...prev, imageUrl: primary, galleryUrls: rest }));
            setPhotoSavedMsg('');
            if (primary || rest.length) setPhotosOpen(true);
          }}
          maxGallery={6}
          onSnapRead={(url) => runSnapRead(url, { attachUrl: url })}
          snapReading={snapReading}
          isAdmin={isAdmin}
          isLocked={photoLocked}
          onToggleLock={() => setPhotoLocked((p) => !p)}
          defaultImageUrl={f.defaultImageUrl}
          isDefaultImage={Boolean(f.imageUrl && f.defaultImageUrl && f.imageUrl === f.defaultImageUrl)}
          onSelectDefaultImage={(url) => {
            set('defaultImageUrl')(url);
            setPhotoSavedMsg(url ? 'Selected as Default Image — tap "Approve & Save Photos" to save.' : 'Cleared Default Image — tap "Approve & Save Photos" to save.');
          }}
          onAdminApproveSave={handleAdminSavePhoto}
          savingPhoto={savingPhoto}
          photoSavedMsg={photoSavedMsg}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label htmlFor={`${activeKind}-image-expires`} className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-1.5">
              Photo Expiry Date <span className="text-gray-500 font-normal normal-case">(Optional — reverts to default after date)</span>
            </label>
            <input
              id={`${activeKind}-image-expires`}
              type="date"
              value={f.imageExpiresAt}
              onChange={onInput('imageExpiresAt')}
              className={INPUT}
            />
          </div>
          {activeKind === 'business' && (() => {
            const availablePhotos = [f.imageUrl, ...(Array.isArray(f.galleryUrls) ? f.galleryUrls : [])].filter(Boolean);
            return (
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-gray-700">
                  Custom Default Image <span className="text-gray-500 font-normal normal-case">(Optional fallback)</span>
                </label>
                {availablePhotos.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-600 font-medium">Pick from uploaded photos:</p>
                    <div className="grid grid-cols-4 gap-2">
                      {availablePhotos.map((src, idx) => {
                        const selected = f.defaultImageUrl === src;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => set('defaultImageUrl')(selected ? '' : src)}
                            className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                              selected ? 'border-[#00008b] ring-2 ring-[#00008b]/30' : 'border-gray-200 hover:border-gray-400'
                            }`}
                            title={selected ? 'Selected as Custom Default Image' : 'Use as Custom Default Image'}
                          >
                            <img src={src} alt={`Default option ${idx + 1}`} className="w-full h-full object-cover" />
                            {selected && (
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#00008b] text-white text-[10px] font-black">
                                Default
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Upload a main or gallery photo above to pick it as your default image.</p>
                )}
                <button
                  type="button"
                  onClick={() => setShowDefaultUrlInput((v) => !v)}
                  className="text-xs font-bold text-[#00008b] hover:underline cursor-pointer"
                >
                  {showDefaultUrlInput ? 'Hide image link input' : 'Or paste an image link'}
                </button>
                {showDefaultUrlInput && (
                  <input
                    id="business-default-img"
                    type="text"
                    value={f.defaultImageUrl}
                    onChange={onInput('defaultImageUrl')}
                    placeholder="https://... saved fallback when promo photo expires"
                    className={INPUT}
                  />
                )}
              </div>
            );
          })()}
        </div>
      </GuidedSection>

      {/* SECTION 5: YOUR CONTACT & CONFIRMATION */}
      <GuidedSection
        id={`${activeKind}-sec-contact`}
        stepNumber={5}
        title={isAdmin ? 'Contact & Admin Options' : 'Your Contact & Confirmation'}
        subtitle={
          isAdmin
            ? 'Optional for admins — leave blank or fill any details and edit again anytime.'
            : 'Private verification details — never shown publicly on the website.'
        }
        stat={guided.sectionStats.contact}
        isAdmin={isAdmin}
      >
        {/* Free Community Newsletters & Welcome Hamper (Public Create Mode) */}
        {!isAdmin && !isEdit && (
          <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-3.5 text-left">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-[#00008b] block mb-1">Free Community Newsletters</span>
              <p className="text-xs text-gray-600 font-medium">Optional. You can unsubscribe at any time.</p>
            </div>
            <div className="space-y-3 pt-1">
              <CheckRow
                checked={f.joinNewsletter}
                onChange={set('joinNewsletter')}
                title="Subscribe to both Monday and Thursday Welcome East Gwillimbury newsletter editions"
              >
                One sign-up includes both the <strong>Monday newsletter</strong> (Monday to Friday listings) and the <strong>Thursday newsletter</strong> (this coming weekend and next weekend — Friday, Saturday and Sunday listings).
              </CheckRow>
              <CheckRow
                checked={f.hamperContact}
                onChange={set('hamperContact')}
                title="Please send me information about the Welcome Hamper"
              >
                Offer a coupon to new East Gwillimbury residents. <a href="/hamper/" target="_blank" rel="noopener noreferrer" className="underline text-[#00008b]">About the program</a>
              </CheckRow>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-4 text-left">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#00008b] shrink-0" />
            <h3 className="text-sm font-black uppercase tracking-wider text-[#00008b]">Contact Verification Details</h3>
          </div>

          {activeKind !== 'business' && (
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3">
              <div>
                <span className="block text-xs font-black uppercase tracking-wider text-slate-800">
                  Who is confirming this {activeKind === 'dining' ? 'dining special' : activeKind === 'sale' ? 'sale' : 'event'}?
                </span>
                <p className="text-xs text-slate-600 mt-0.5">
                  Tell us whether you represent the business/venue, or if you are hosting at a venue that isn&apos;t yours.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Who is confirming this listing">
                {[
                  { id: 'owner', label: 'I represent this business / venue' },
                  { id: 'guest_host', label: 'Hosting at a venue that isn’t mine' },
                  { id: 'staff', label: isAdmin ? 'Staff / Admin entry' : 'Community / Volunteer' },
                ].map((opt) => {
                  const active = (f.confirmerRole || 'owner') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (opt.id === 'guest_host') {
                          set('confirmerRole')(opt.id);
                        } else {
                          setF((prev) => ({
                            ...prev,
                            confirmerRole: opt.id,
                            venueName: '',
                            venueDirectoryListingId: null,
                            associateVenuePage: false,
                          }));
                        }
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#00008b] border-[#00008b] text-white shadow-xs'
                          : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {f.confirmerRole === 'guest_host' && (
                <div className="pt-2 space-y-3 border-t border-slate-200">
                  <div>
                    <span className="block text-xs font-black uppercase tracking-wider text-slate-800 mb-1.5">
                      Should we post only the {activeKind === 'dining' ? 'dining special' : activeKind === 'sale' ? 'sale' : 'event'}, or also associate and add it to the venue&apos;s business page?
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Venue business page association">
                      <button
                        type="button"
                        aria-pressed={!f.associateVenuePage}
                        onClick={() => setF((prev) => ({ ...prev, associateVenuePage: false, venueDirectoryListingId: null }))}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold text-left transition-colors cursor-pointer ${
                          !f.associateVenuePage
                            ? 'bg-[#00008b] border-[#00008b] text-white shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        Post only the {activeKind === 'dining' ? 'dining special' : activeKind === 'sale' ? 'sale' : 'event'}
                      </button>
                      <button
                        type="button"
                        aria-pressed={Boolean(f.associateVenuePage)}
                        onClick={() => {
                          const match = f.venueName ? directoryBusinesses.find((b) => businessesMatch(f.venueName, b.name)) : null;
                          setF((prev) => ({ ...prev, associateVenuePage: true, venueDirectoryListingId: match ? match.id : prev.venueDirectoryListingId }));
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold text-left transition-colors cursor-pointer ${
                          f.associateVenuePage
                            ? 'bg-[#00008b] border-[#00008b] text-white shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        Associate &amp; add to venue&apos;s business page
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${activeKind}-venue-name`} className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-1">
                      Host Venue Name (Where it&apos;s happening{f.associateVenuePage ? ' — pick from directory to link' : ' — optional'})
                    </label>
                    <input
                      id={`${activeKind}-venue-name`}
                      type="text"
                      list={`${activeKind}-directory-businesses`}
                      value={f.venueName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const match = directoryBusinesses.find((b) => businessesMatch(val, b.name));
                        setF((prev) => ({
                          ...prev,
                          venueName: val,
                          venueDirectoryListingId: prev.associateVenuePage && match ? match.id : null,
                          location: (!prev.location && match?.location) ? match.location : prev.location,
                        }));
                      }}
                      placeholder="e.g. The Link, Briars Resort, or host restaurant name"
                      className={INPUT}
                    />
                    {f.associateVenuePage && f.venueDirectoryListingId && (
                      <p className="mt-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        &#10003; Connected to venue&apos;s Business Directory page ({f.venueName}).
                      </p>
                    )}
                    {f.associateVenuePage && f.venueName.trim() && !f.venueDirectoryListingId && (
                      <p className="mt-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        Pick a business from the dropdown list to link its Business Directory page.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <GuidedField
              htmlFor={`${activeKind}-first-name`}
              label="First Name"
              fieldState={guided.fieldStates.firstName}
              required={!isEdit && isFieldRequired(activeKind, 'firstName', isAdmin)}
              isAdmin={isAdmin}
              error={errField === 'name' && !String(f.firstName || '').trim() ? error?.message : null}
            >
              <div className="relative">
                <User className={ICON} />
                <input
                  id={`${activeKind}-first-name`}
                  type="text"
                  required={!isEdit && isFieldRequired(activeKind, 'firstName', isAdmin)}
                  autoComplete="given-name"
                  value={f.firstName}
                  onChange={onInput('firstName')}
                  placeholder="e.g. Shelley"
                  className={ICON_INPUT}
                />
              </div>
            </GuidedField>

            <GuidedField
              htmlFor={`${activeKind}-last-name`}
              label="Last Name"
              fieldState={guided.fieldStates.lastName}
              required={!isEdit && isFieldRequired(activeKind, 'lastName', isAdmin)}
              isAdmin={isAdmin}
              error={errField === 'name' && Boolean(String(f.firstName || '').trim()) ? error?.message : null}
            >
              <div className="relative">
                <User className={ICON} />
                <input
                  id={`${activeKind}-last-name`}
                  type="text"
                  required={!isEdit && isFieldRequired(activeKind, 'lastName', isAdmin)}
                  autoComplete="family-name"
                  value={f.lastName}
                  onChange={onInput('lastName')}
                  placeholder="e.g. Smith"
                  className={ICON_INPUT}
                />
              </div>
            </GuidedField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <GuidedField
              htmlFor={`${activeKind}-email`}
              label="Contact Email"
              fieldState={guided.fieldStates.email}
              required={!isEdit && isFieldRequired(activeKind, 'email', isAdmin)}
              isAdmin={isAdmin}
              error={errField === 'email' ? error?.message : null}
            >
              <div className="relative">
                <Mail className={ICON} />
                <input
                  id={`${activeKind}-email`}
                  type="email"
                  required={!isEdit && isFieldRequired(activeKind, 'email', isAdmin)}
                  readOnly={isEdit && !isAdmin}
                  autoComplete="email"
                  value={f.email}
                  onChange={onInput('email')}
                  placeholder="you@example.ca"
                  className={`${ICON_INPUT} ${isEdit && !isAdmin ? 'bg-slate-100 text-slate-600' : ''}`}
                />
              </div>
            </GuidedField>

            <GuidedField
              htmlFor={`${activeKind}-phone`}
              label="Contact Phone Number"
              fieldState={guided.fieldStates.phone}
              required={!isEdit && isFieldRequired(activeKind, 'phone', isAdmin)}
              isAdmin={isAdmin}
              error={errField === 'phone' ? error?.message : null}
            >
              <div className="relative">
                <Phone className={ICON} />
                <input
                  id={`${activeKind}-phone`}
                  type="tel"
                  required={!isEdit && isFieldRequired(activeKind, 'phone', isAdmin)}
                  autoComplete="tel"
                  maxLength={14}
                  value={f.phone}
                  onChange={(e) => set('phone')(formatPhoneNumber(e.target.value))}
                  placeholder="(905) 999-1464"
                  className={ICON_INPUT}
                />
              </div>
            </GuidedField>
          </div>
        </div>

        {/* Terms + Privacy (Public Create Mode Only) */}
        {!isAdmin && !isEdit && (
          <GuidedField
            fieldState={guided.fieldStates.agreements}
            required
            isAdmin={false}
            error={errField === 'agreements' ? error?.message : null}
          >
            <AgreementCheckboxes
              agreePrivacy={f.agreePrivacy}
              setAgreePrivacy={set('agreePrivacy')}
              agreeTerms={f.agreeTerms}
              setAgreeTerms={set('agreeTerms')}
              disabled={submitting}
            />
          </GuidedField>
        )}

        {/* Admin-Only Strip (Zero required restrictions; hidden for public) */}
        {isAdmin && (
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-indigo-950">Admin Controls (Optional)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${activeKind}-admin-status`} className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-1">
                  Approval Status
                </label>
                <select id={`${activeKind}-admin-status`} value={f.adminStatus} onChange={onInput('adminStatus')} className={INPUT}>
                  <option value="approved">Approved &amp; Live</option>
                  <option value="pending">Pending Review</option>
                  {activeKind !== 'business' && <option value="pending_verification">Waiting for Email Confirmation</option>}
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              {activeKind === 'business' ? (
                <div>
                  <label htmlFor="business-listing-type" className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-1">
                    Listing Type
                  </label>
                  <select id="business-listing-type" value={f.listingType} onChange={onInput('listingType')} className={INPUT}>
                    <option value="business">Business</option>
                    <option value="venue">Venue / Hall / Park</option>
                  </select>
                </div>
              ) : activeKind === 'event' ? (
                <label className="flex items-center gap-2.5 min-h-[44px] pt-5 cursor-pointer text-sm font-bold text-indigo-950">
                  <input type="checkbox" checked={f.isSpotlight} onChange={(e) => set('isSpotlight')(e.target.checked)} className="w-5 h-5 rounded" />
                  <span>Featured Weekend Spotlight</span>
                </label>
              ) : null}
            </div>
          </div>
        )}
      </GuidedSection>

      {error && (
        <div className="p-4 rounded-xl bg-[#dc2626] border-2 border-[#b91c1c] text-white text-sm font-bold flex items-start gap-3 text-left shadow-md" role="alert">
          <AlertCircle className="w-5 h-5 text-white shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-black text-white uppercase tracking-wider text-xs">
              {{
                title: 'Please Check: Title',
                businessName: 'Please Check: Business / Organization Name',
                category: 'Please Check: Category',
                priceText: 'Please Check: Discount / Deal Text',
                schedule: 'Please Check: Dates & Times',
                location: 'Please Check: Street Address / Location',
                community: 'Please Check: Community Area',
                link: 'Please Check: Website Link',
                summary: 'Please Check: Description',
                name: 'Please Check: First & Last Name',
                email: 'Please Check: Contact Email',
                phone: 'Please Check: Contact Phone Number',
                agreements: 'Please Check: Privacy Policy & Terms',
              }[error.field] || 'Submission Incomplete'}
            </p>
            <p className="text-sm font-semibold text-white/95 mt-0.5 break-words">{error.message}</p>
          </div>
        </div>
      )}

      {activeKind === 'business' && isEdit && initialRow?.id && (
        <ConnectedBusinessItems
          businessId={initialRow.id}
          businessName={f.businessName || initialRow.name}
          isAdmin={isAdmin}
          currentReturnUrl={typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/staff/businesses.html'}
        />
      )}

      {/* Submit Bar */}
      <div className="pt-4 border-t border-gray-100 flex flex-wrap-reverse items-center justify-between gap-3">
        {onCancel ? (
          <button type="button" onClick={onCancel} className="min-h-[44px] px-4 py-2 text-sm font-bold text-gray-600 hover:text-gray-900">
            Cancel
          </button>
        ) : (
          <Link to={k.crumbTo} className="min-h-[44px] inline-flex items-center text-sm font-bold text-gray-600 hover:text-gray-900">
            Cancel
          </Link>
        )}

        {isEdit && isAdmin && onDeleted && initialRow?.id && (
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              const label = f.title || f.businessName || 'this item';
              if (!window.confirm(`Delete "${label}" permanently?`)) return;
              setSubmitting(true);
              try {
                const table = activeKind === 'business' ? 'directory_listings' : 'vendor_events';
                const { error: delErr } = await supabase.from(table).delete().eq('id', initialRow.id);
                if (delErr) throw delErr;
                onDeleted();
              } catch (err) {
                fail(err?.message || 'Delete failed.');
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Delete</span>
          </button>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={`w-full sm:w-auto min-h-[48px] px-6 sm:px-8 py-3.5 rounded-xl font-black text-base sm:text-sm transition-colors shadow-md disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer ${
            guided.ready
              ? 'bg-[#00008b] hover:bg-blue-900 text-white'
              : 'bg-slate-800 hover:bg-[#00008b] text-white'
          }`}
        >
          {guided.ready && !submitting && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>
            {submitting
              ? 'Saving...'
              : isEdit
                ? 'Save Changes'
                : isAdmin
                  ? k.adminSubmitLabel
                  : guided.remainingCount > 0
                    ? `${k.submitLabel} (${guided.remainingCount} left)`
                    : k.submitLabel}
          </span>
        </button>
      </div>
    </form>
  );

  if (embedded) {
    return (
      <div className="min-w-0">
        {formContent}
        <DuplicateWarningModal
          isOpen={duplicateWarning.isOpen}
          matchedListing={duplicateWarning.matchedListing}
          matchReasons={duplicateWarning.matchReasons}
          score={duplicateWarning.score}
          onCancel={handleCancelDuplicate}
          onBypass={handleBypassDuplicate}
          isSubmitting={submitting}
        />
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 md:px-8 lg:px-12 py-8 min-w-0">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-500 mb-6">
        <Link to="/" className="hover:text-[#00008b] flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
        <span>/</span>
        <Link to={k.crumbTo} className="hover:text-[#00008b]">{k.crumbLabel}</Link>
        <span>/</span>
        <span className="text-gray-900 font-bold">{k.crumbCurrent}</span>
      </div>

      <div className="w-full max-w-3xl mx-auto min-w-0">
        {!submittedData && (
          <div className="mb-6">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3 ${k.badgeClass}`}>
              <BadgeIcon className="w-3.5 h-3.5" />
              <span>{k.badge}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-gray-900 tracking-tight break-words">{k.heading}</h1>
            <p className="text-gray-600 text-base mt-2">{k.intro}</p>
            {activeKind === 'event' && (
              <div className="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3 text-left">
                <Tag className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-bold">Why Prices May Not Be Displayed</p>
                  <p className="mt-0.5 text-amber-800 leading-relaxed">
                    We do not automatically include prices in event listings. If you want to include prices, add them to the description and provide your official registration link below. We are not responsible for errors or omissions.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {formContent}
      </div>

      <DuplicateWarningModal
        isOpen={duplicateWarning.isOpen}
        matchedListing={duplicateWarning.matchedListing}
        matchReasons={duplicateWarning.matchReasons}
        score={duplicateWarning.score}
        onCancel={handleCancelDuplicate}
        onBypass={handleBypassDuplicate}
        isSubmitting={submitting}
      />
    </div>
  );
}
