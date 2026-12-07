import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Building2, MapPin, Phone, Globe, ExternalLink, Calendar, Utensils, Tag, Map as MapIcon, ArrowRight, ShieldCheck, Clock, LogIn } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { trackedLink, detailPath, hasMerchantLink, businessPath, listingKind, safeHref } from '../utils/links';
import { coreBusinessSearchTerm, businessesMatch, apostropheTolerantLike } from '../utils/businessMatch';
import { resolveBusinessImage, getActiveSpecialNotice } from '../utils/listingImage';
import { matchEventToCalendarDay, isListingExpired } from '../services/discoveryService';
import ClaimBusinessModal from './ClaimBusinessModal';
import MenuAccordion from './MenuAccordion';

// "About the business" + "More from this business" on a listing's detail page (v59).
// Shows the business's Businesses-directory entry and its other approved events,
// dining specials and sales. Renders nothing if there is neither.

function kindOf(item) {
  return listingKind(item);
}

function nextOccurrenceDate(item) {
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  for (let offset = 0; offset <= 45; offset++) {
    const d = new Date(todayMid.getTime() + offset * 86400000);
    if (matchEventToCalendarDay(item, d, offset, todayMid)) {
      return d;
    }
  }
  return null;
}

function shortDate(item) {
  const isRecurring =
    item.date_type === 'recurring' ||
    Boolean(item.recurrence_rule) ||
    /\b(every|weekly|monthly|daily)\b/i.test(item.event_date_label || '');
  const raw = item.event_start_date || item.expires_after;
  const now = new Date();
  const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (isRecurring || (raw && raw < todayYmd)) {
    const nextD = nextOccurrenceDate(item);
    if (nextD) {
      return nextD.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
    }
    if (isRecurring) {
      return item.event_date_label || '';
    }
  }

  if (!raw) return item.event_date_label || '';
  const d = new Date(`${raw}T12:00:00`);
  return isNaN(d) ? (item.event_date_label || '') : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

const GROUPS = [
  { key: 'dining', label: 'Dining specials', Icon: Utensils },
  { key: 'sale', label: 'Sales & offers', Icon: Tag },
  { key: 'event', label: 'Events', Icon: Calendar },
];

const ARCHIVE_PAGE_SIZE = 10;

// Used on listing pages (event = the listing being shown) and on the business page
// (/businesses/<name>: listing passed in directly, page = 'business').
export default function BusinessPanel({ event, listing: listingProp = null, page = 'event-details', hideDiningSpecials = false }) {
  const location = useLocation();
  const [listing, setListing] = useState(listingProp);
  const [related, setRelated] = useState([]);
  const [ownerPastListings, setOwnerPastListings] = useState([]);
  const [archivePage, setArchivePage] = useState(1);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const businessName = String(listingProp?.name || event?.business_name || '').trim();
  const excludeId = event?.id || null;

  useEffect(() => {
    let alive = true;
    setListing(listingProp);
    setRelated([]);
    setOwnerPastListings([]);
    setArchivePage(1);
    if (businessName.length < 3) return undefined;
    (async () => {
      try {
        const pattern = apostropheTolerantLike(businessName);
        const coreBase = coreBusinessSearchTerm(businessName) || businessName;
        const fuzzyBase = apostropheTolerantLike(coreBase);
        const safeTokens = coreBase
          .replace(/[,()]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3 && !/^(the|and|for|of)$/i.test(t));
        const escLike = (v) => apostropheTolerantLike(v);
        const spacedLike = safeTokens.length ? `%${safeTokens.map(escLike).join('%')}%` : `%${fuzzyBase}%`;
        const leadToken = safeTokens[0] || '';
        const leadPrefix = leadToken.length >= 8 ? leadToken.slice(0, 6) : leadToken;
        const leadLike = leadPrefix.length >= 4 ? `%${escLike(leadPrefix)}%` : spacedLike;
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
        const dirId = listingProp?.id || event?.directory_listing_id || null;
        const resolveDir = async () => {
          if (listingProp) return { data: [listingProp] };
          const dirFullCols = 'id, slug, name, category, community, location, phone, link, listing_type, notes, image_url, default_image_url, image_expires_at, hours, special_notice, special_notice_expires_at, menu_items, menu_updated_at';
          const dirBaseCols = 'id, slug, name, category, community, location, phone, link, listing_type, notes, image_url';
          const safeDirQuery = async (build) => {
            let res = await build(dirFullCols);
            if (res.error && /default_image_url|image_expires_at|hours|special_notice|special_notice_expires_at|menu_items|menu_updated_at/.test(res.error.message || '')) {
              res = await build(dirBaseCols);
            }
            return res;
          };
          if (event?.directory_listing_id) {
            const byId = await safeDirQuery((cols) => supabase.from('directory_listings')
              .select(cols).eq('status', 'approved').eq('id', event.directory_listing_id).limit(1));
            if (byId.data && byId.data.length) return byId;
          }
          const exact = await safeDirQuery((cols) => supabase.from('directory_listings')
            .select(cols).eq('status', 'approved').ilike('name', pattern).limit(1));
          if (exact.data && exact.data.length) return exact;
          if (coreBase.length >= 4) {
            const cands = await safeDirQuery((cols) => supabase.from('directory_listings')
              .select(cols).eq('status', 'approved').or(`name.ilike.${spacedLike},name.ilike.${leadLike}`).limit(40));
            const hit = (cands.data || []).find((r) => businessesMatch(businessName, r.name));
            if (hit) return { data: [hit] };
          }
          return { data: [] };
        };
        const [dir, more, partnerRes] = await Promise.all([
          resolveDir(),
          (() => {
            let q = supabase.from('vendor_events')
              .select('id, slug, title, category, business_name, event_date_label, event_start_date, expires_after, date_type, recurrence_rule, price_text, summary, directory_listing_id, venue_directory_listing_id, venue_name')
              .eq('status', 'approved')
              .or(`expires_after.is.null,expires_after.gte.${today}`)
              .order('event_start_date', { ascending: true, nullsFirst: false })
              .limit(60);
            const nameOrs = [`business_name.ilike.${spacedLike}`];
            if (leadLike !== spacedLike) nameOrs.push(`business_name.ilike.${leadLike}`);
            if (dirId) {
              nameOrs.unshift(`venue_directory_listing_id.eq.${dirId}`);
              nameOrs.unshift(`directory_listing_id.eq.${dirId}`);
            }
            q = q.or(nameOrs.join(','));
            if (excludeId) q = q.neq('id', excludeId);
            return q;
          })(),
          supabase.from('partners')
            .select('id, business_name, offer_details, category, location')
            .eq('status', 'Approved')
            .or(leadLike !== spacedLike ? `business_name.ilike.${spacedLike},business_name.ilike.${leadLike}` : `business_name.ilike.${spacedLike}`)
            .limit(20),
        ]);
        if (!alive) return;
        const resolved = dir.data && dir.data.length ? dir.data[0] : null;
        const resolvedId = resolved?.id || dirId;
        const matchRefName = resolved?.name || businessName;
        let rawEvRows = more.error
          ? (await (() => {
              let fb = supabase.from('vendor_events')
                .select('id, slug, title, category, business_name, event_date_label, event_start_date, expires_after, date_type, recurrence_rule, price_text, summary')
                .eq('status', 'approved')
                .or(leadLike !== spacedLike ? `business_name.ilike.${spacedLike},business_name.ilike.${leadLike}` : `business_name.ilike.${spacedLike}`)
                .or(`expires_after.is.null,expires_after.gte.${today}`)
                .order('event_start_date', { ascending: true, nullsFirst: false })
                .limit(60);
              if (excludeId) fb = fb.neq('id', excludeId);
              return fb;
            })()).data || []
          : (more.data || []);
        const NEWS_CATS = new Set(['local_news', 'municipal_news', 'news', 'press_release', 'press', 'community_update']);
        const evRows = rawEvRows.filter((row) => {
          if (NEWS_CATS.has(String(row.category || '').toLowerCase().trim())) return false;
          if (isListingExpired(row)) return false;
          if (resolvedId && ((row.directory_listing_id && row.directory_listing_id === resolvedId) || (row.venue_directory_listing_id && row.venue_directory_listing_id === resolvedId))) return true;
          return businessesMatch(matchRefName, row.business_name) || businessesMatch(businessName, row.business_name);
        });
        const partnerRows = (partnerRes?.data || [])
          .filter((p) => businessesMatch(matchRefName, p.business_name) || businessesMatch(businessName, p.business_name))
          .map((p) => ({
            id: `partner-${p.id}`,
            slug: null,
            title: p.offer_details || `${p.business_name} Special Offer`,
            category: 'special_sale',
            event_date_label: 'Ongoing Partner Offer',
            price_text: p.offer_details || '',
          }));
        setListing(resolved);
        setRelated([...evRows, ...partnerRows]);
        if (resolved?.id) {
          supabase.rpc('wg_claimed_business_ids').then(({ data: ids }) => {
            if (alive && Array.isArray(ids)) setAlreadyClaimed(ids.includes(resolved.id));
          }).catch(() => {});

          // If the signed-in visitor has claimed this business (or is admin), load all previous events
          // posted by admin, crawler, or their account (paginated at 10 listings per page).
          (async () => {
            try {
              const { data: sessData } = await supabase.auth.getSession();
              if (!alive || !sessData?.session?.user) return;
              let canManage = false;
              try {
                const { data: canRes } = await supabase.rpc('wg_user_can_manage_business', { p_business_id: resolved.id });
                if (canRes === true) canManage = true;
              } catch (_) {}
              if (!canManage) {
                try {
                  const { data: profRes } = await supabase.rpc('wg_get_my_business_profile', { business_id_input: resolved.id });
                  if (profRes?.ok) canManage = true;
                } catch (_) {}
              }
              if (!alive || !canManage) return;
              const archOrs = [`directory_listing_id.eq.${resolved.id}`, `business_name.ilike.${spacedLike}`];
              if (leadLike !== spacedLike) archOrs.push(`business_name.ilike.${leadLike}`);
              let archRes = await supabase
                .from('vendor_events')
                .select('id, slug, title, category, business_name, event_date_label, event_start_date, expires_after, date_type, recurrence_rule, price_text, summary, directory_listing_id')
                .eq('status', 'approved')
                .or(archOrs.join(','))
                .order('event_start_date', { ascending: false, nullsFirst: false })
                .limit(200);
              if (archRes.error) {
                archRes = await supabase
                  .from('vendor_events')
                  .select('id, slug, title, category, business_name, event_date_label, event_start_date, expires_after, date_type, recurrence_rule, price_text, summary')
                  .eq('status', 'approved')
                  .or(leadLike !== spacedLike ? `business_name.ilike.${spacedLike},business_name.ilike.${leadLike}` : `business_name.ilike.${spacedLike}`)
                  .order('event_start_date', { ascending: false, nullsFirst: false })
                  .limit(200);
              }
              const allBizRows = archRes.data;
              if (!alive || !Array.isArray(allBizRows)) return;
              const pastOnly = allBizRows.filter((r) =>
                !NEWS_CATS.has(String(r.category || '').toLowerCase().trim()) &&
                isListingExpired(r) &&
                ((r.directory_listing_id && r.directory_listing_id === resolved.id) || businessesMatch(resolved.name, r.business_name))
              );
              setOwnerPastListings(pastOnly);
            } catch (_) {}
          })();
        }
      } catch (_) {
        // The panel is extra information; the page works without it.
      }
    })();
    return () => { alive = false; };
  }, [businessName, excludeId, listingProp]);

  const isGenericMenuRow = (item) => /^(regular menu(\s*(&|•)\s*(local\s*)?dining\s*info)?|menu\s*&\s*(local\s*)?dining\s*info|no current special(s)?|dining\s*listing)$/i.test(String(item?.title || '').trim());
  const nonExpiredRelated = related.filter((it) => !isListingExpired(it));
  const rawFilteredRelated = hideDiningSpecials ? nonExpiredRelated.filter((it) => kindOf(it) !== 'dining') : nonExpiredRelated;
  const visibleRelated = rawFilteredRelated.filter((it) => !(kindOf(it) === 'dining' && isGenericMenuRow(it)));

  if (!listing && visibleRelated.length === 0 && page !== 'business') return null;

  const isDiningBusiness = /(dining|restaurant|bakery|cafe|café|bistro|pub|grill|pizzeria|pizza|diner|eatery|food|bar|brewery|winery|catering|deli|ice\s+cream)/i.test(
    `${listing?.category || ''} ${listing?.name || businessName}`
  );

  const siteLink = listing && hasMerchantLink(listing.link)
    ? (trackedLink('directory', listing.id, page === 'business' ? 'business-page' : 'event-details-business') || safeHref(listing.link))
    : null;
  const mapQuery = listing ? [listing.name, listing.location, listing.community].filter(Boolean).join(', ') + (/(georgina|, on )/i.test(`${listing.location} ${listing.community}`) ? '' : ', Georgina, ON') : '';

  const eventKind = event ? kindOf(event) : '';
  const fromState = page !== 'business' ? {
    from: {
      path: `${location.pathname}${location.search}`,
      label: event?.title || businessName || 'Previous page',
      sectionPath: eventKind === 'dining' ? '/dining' : eventKind === 'sale' ? '/sales' : '/events',
      sectionLabel: eventKind === 'dining' ? 'Dining' : eventKind === 'sale' ? 'Sales' : 'Events',
    },
  } : undefined;

  const featureImg = listing ? (
    <img
      src={resolveBusinessImage(listing, '/placeholder-500x500.jpg')}
      alt={listing.name || businessName}
      onError={(e) => {
        if (!e.currentTarget.src.endsWith('/placeholder-500x500.jpg')) e.currentTarget.src = '/placeholder-500x500.jpg';
      }}
      className={page === 'business'
        ? 'w-full aspect-square object-contain sm:object-cover rounded-2xl border border-gray-200 bg-gray-50'
        : 'w-14 h-14 sm:w-20 sm:h-20 aspect-square object-cover rounded-xl border border-gray-200 bg-gray-50 shrink-0'}
    />
  ) : null;

  const noSpecialsSection = page === 'business' && visibleRelated.length === 0 ? (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-white text-slate-700 border border-slate-200">
          {isDiningBusiness ? 'Regular Menu • No Current Specials' : 'No Current Specials Listed'}
        </span>
      </div>
      <h3 className="text-base sm:text-lg font-black text-gray-900">
        How to Submit a Special, Menu or Event
      </h3>
      <p className="text-sm sm:text-base text-gray-700 leading-relaxed">
        We don&apos;t have a current special posted for <strong>{listing?.name || businessName}</strong> right now. Business owners, staff, or community members can share one for free:
      </p>
      <ul className="text-sm text-gray-700 space-y-2 leading-relaxed list-disc pl-5">
        <li>
          <strong>Take a Picture or Screenshot:</strong> Snap a quick photo of a <strong>menu</strong>, <strong>specials board</strong>, or a screenshot of a <strong>Facebook or Instagram post</strong>.
        </li>
        <li>
          <strong>Upload &amp; Submit:</strong> Open our quick submission form, attach the photo (or paste the post/menu link and details), and pick the dates or weekly schedule.
        </li>
        <li>
          <strong>Fast Local Verification:</strong> Confirm via email so our team can verify and publish it to the website &amp; community newsletter.
        </li>
      </ul>
      <div className="pt-1 flex flex-wrap items-center gap-2.5">
        <Link
          to={isDiningBusiness ? '/submission?tab=dining' : '/submission?tab=events'}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-xs sm:text-sm font-black uppercase tracking-wider transition-colors shadow-xs"
        >
          <span>{isDiningBusiness ? '+ Submit Dining Special or Menu Photo' : '+ Submit Special, Sale or Event'}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>
      </div>
    </div>
  ) : null;

  const relatedSection = visibleRelated.length > 0 ? (
    <div className={page === 'business' ? 'rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5 space-y-4' : 'space-y-4'}>
      <h3 className="text-sm font-black uppercase tracking-wider text-gray-800">{page === 'business' ? 'Current Specials, Events & Offers' : `More from ${listing?.name || businessName}`}</h3>
      {GROUPS.map(({ key, label, Icon }) => {
        const items = visibleRelated.filter((it) => kindOf(it) === key);
        if (!items.length) return null;
        const isExpanded = !!expandedGroups[key];
        const visibleItems = isExpanded ? items : items.slice(0, 4);
        return (
          <div key={key}>
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-gray-600 mb-2">
              <Icon className="w-3.5 h-3.5 text-amber-700" /> {label}
            </p>
            <ul className={page === 'business' ? 'grid gap-3' : 'grid gap-2 sm:grid-cols-2'}>
              {visibleItems.map((it) => (
                <li key={it.id}>
                  <Link
                    to={detailPath(it)}
                    state={page === 'business' && listing?.slug ? {
                      from: {
                        path: `/businesses/${listing.slug}`,
                        label: listing.name,
                        sectionPath: key === 'dining' ? '/dining' : key === 'sale' ? '/sales' : '/events',
                        sectionLabel: key === 'dining' ? 'Dining' : key === 'sale' ? 'Sales' : 'Events',
                      },
                    } : undefined}
                    className="block p-3.5 rounded-xl border border-gray-200 bg-white hover:border-[#00008b] transition shadow-sm group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 flex-1 text-base font-extrabold text-gray-900 group-hover:text-[#00008b] break-words">
                        {key === 'dining' ? `★ ${it.title}` : it.title}
                      </span>
                      <span className="shrink-0 text-xs font-black text-[#00008b] group-hover:underline mt-0.5">
                        View Details &rarr;
                      </span>
                    </div>
                    <span className="block text-xs font-semibold text-amber-900 mt-0.5">
                      {[shortDate(it), key !== 'event' ? it.price_text : ''].filter(Boolean).join(' • ')}
                    </span>
                    {page === 'business' && it.summary && (
                      <p className="text-sm text-gray-700 mt-1.5 leading-relaxed whitespace-pre-line">
                        {it.summary}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            {items.length > 4 && (
              <button
                type="button"
                onClick={() => setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }))}
                className="mt-2.5 text-xs font-bold text-[#00008b] hover:underline"
              >
                {isExpanded ? 'Show fewer' : `Show all ${items.length} ${label.toLowerCase()}`}
              </button>
            )}
          </div>
        );
      })}
    </div>
  ) : null;

  const activeSpecialNotice = getActiveSpecialNotice(listing);
  const specialNoticeBlock = activeSpecialNotice ? (
    <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 sm:p-5 space-y-1.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Special Hours &amp; Notice</span>
        </p>
        {listing?.special_notice_expires_at && (
          <span className="text-xs font-bold text-amber-800">
            Through {listing.special_notice_expires_at}
          </span>
        )}
      </div>
      <p className="text-sm sm:text-base font-semibold text-amber-950 leading-relaxed whitespace-pre-line">
        {activeSpecialNotice}
      </p>
    </div>
  ) : null;

  return (
    <section className={`${page === 'business' ? 'mt-4' : 'mt-8'} bg-white rounded-3xl border border-gray-200 shadow-sm p-5 sm:p-8 space-y-6`}>
      {page !== 'business' ? (
        <div className="space-y-6">
          <div className="min-w-0 space-y-4">
            <div className="flex items-start gap-3 sm:gap-4">
              {featureImg || (
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#00008b] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wider text-gray-500">About the business</p>
                <h2 className="text-xl font-black text-gray-900 break-words">
                  {listing?.slug
                    ? <Link to={businessPath(listing)} state={fromState} className="hover:text-[#00008b] hover:underline">{String(listing.name || '').replace(/\bQv\b/g, 'QV')}</Link>
                    : String(listing?.name || businessName).replace(/\bQv\b/g, 'QV')}
                </h2>
                {listing?.category && <p className="text-sm text-gray-600">{listing.category}</p>}
              </div>
            </div>
            {listing && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                {(listing.location || listing.community) && (
                  <div className="flex items-start gap-2 text-gray-700">
                    <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{[listing.location, listing.community].filter(Boolean).join(' • ')}</span>
                  </div>
                )}
                {mapQuery && (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noopener noreferrer"
                    className="flex items-start gap-2 font-bold text-green-800 hover:text-green-900 hover:underline" title="Open this business in Google Maps">
                    <MapIcon className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Directions &amp; Reviews</span>
                  </a>
                )}
                {listing.phone && (
                  <a href={`tel:${String(listing.phone).replace(/[^\d+]/g, '')}`} className="flex items-start gap-2 text-gray-700 hover:text-[#00008b]">
                    <Phone className="w-4 h-4 text-[#00008b] shrink-0 mt-0.5" />
                    <span>{listing.phone}</span>
                  </a>
                )}
                {siteLink ? (
                  <a href={siteLink} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 font-bold text-[#00008b] hover:underline">
                    <Globe className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Business website</span>
                    <ExternalLink className="w-3.5 h-3.5 mt-0.5" />
                  </a>
                ) : (
                  <div className="flex items-start gap-2 text-gray-500 font-medium">
                    <Globe className="w-4 h-4 shrink-0 mt-0.5 text-gray-400" />
                    <span>No website provided</span>
                  </div>
                )}
              </div>
            )}
            {specialNoticeBlock}
            {listing?.hours && String(listing.hours).trim() && (
              <div className="flex items-start gap-2 text-sm text-gray-700">
                <Clock className="w-4 h-4 text-[#00008b] shrink-0 mt-0.5" />
                <span><strong>Hours:</strong> {String(listing.hours).trim()}</span>
              </div>
            )}
            {listing?.notes && String(listing.notes).trim() && (
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">{String(listing.notes).trim()}</p>
            )}
            {listing?.slug && (
              <Link to={businessPath(listing)} state={fromState} className="inline-flex items-center gap-1 text-sm font-black text-[#00008b] hover:underline">
                See the {listing.name} page <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
          {relatedSection}
        </div>
      ) : (
        <div className="space-y-6">
          {listing && (
            <div className="grid gap-3 sm:grid-cols-2 text-sm pb-4 border-b border-gray-100">
              {(listing.location || listing.community) && (
                <div className="flex items-start gap-2 text-gray-700">
                  <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{[listing.location, listing.community].filter(Boolean).join(' • ')}</span>
                </div>
              )}
              {mapQuery && (
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noopener noreferrer"
                  className="flex items-start gap-2 font-bold text-green-800 hover:text-green-900 hover:underline" title="Open this business in Google Maps">
                  <MapIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Directions &amp; Reviews</span>
                </a>
              )}
              {listing.phone && (
                <a href={`tel:${String(listing.phone).replace(/[^\d+]/g, '')}`} className="flex items-start gap-2 text-gray-700 hover:text-[#00008b]">
                  <Phone className="w-4 h-4 text-[#00008b] shrink-0 mt-0.5" />
                  <span>{listing.phone}</span>
                </a>
              )}
              {siteLink ? (
                <a href={siteLink} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 font-bold text-[#00008b] hover:underline">
                  <Globe className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Business website</span>
                  <ExternalLink className="w-3.5 h-3.5 mt-0.5" />
                </a>
              ) : (
                <div className="flex items-start gap-2 text-gray-500 font-medium">
                  <Globe className="w-4 h-4 shrink-0 mt-0.5 text-gray-400" />
                  <span>No website provided</span>
                </div>
              )}
            </div>
          )}

          {/* 50% / 50% 2-column row on tablet & desktop for first two rows; specials/menus/offers full-width below image & business info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
            <div className="min-w-0 space-y-4 order-1 sm:order-none sm:col-start-2 sm:row-start-1">
              {specialNoticeBlock}
              {listing?.hours && String(listing.hours).trim() && (
                <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 flex items-start gap-2.5 text-sm sm:text-base text-gray-800">
                  <Clock className="w-4 h-4 text-[#00008b] shrink-0 mt-1" />
                  <span><strong className="text-[#00008b]">Hours:</strong> {String(listing.hours).trim()}</span>
                </div>
              )}
              {listing?.notes && String(listing.notes).trim() && (
                <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 sm:p-5 space-y-1.5">
                  <h4 className="text-xs font-black uppercase tracking-wider text-gray-500">
                    About {listing.name || businessName}
                  </h4>
                  <p className="text-sm sm:text-base text-gray-700 leading-relaxed whitespace-pre-line">
                    {String(listing.notes).trim()}
                  </p>
                </div>
              )}
            </div>
            {featureImg && (
              <div className="w-full min-w-0 order-2 sm:order-none sm:col-start-1 sm:row-start-1">
                {featureImg}
              </div>
            )}
            <div className="min-w-0 space-y-4 order-3 sm:order-none sm:col-span-2 sm:col-start-1 sm:row-start-2">
              {relatedSection || noSpecialsSection}
            </div>
          </div>
        </div>
      )}

      {(() => {
        const activeGallery = (Array.isArray(listing?.gallery_urls) ? listing.gallery_urls : [])
          .map((it) => (typeof it === 'string' ? { url: it, active: true, caption: '' } : it))
          .filter((it) => it && it.url && it.active !== false)
          .slice(0, 6);
        if (!activeGallery.length) return null;
        return (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
            {activeGallery.map((it, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => window.open(it.url, '_blank', 'noopener,noreferrer')}
                className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-gray-200 bg-gray-100 hover:border-[#00008b] transition-colors cursor-pointer"
                title={it.caption || 'Click to view full size'}
              >
                <img src={it.url} alt={it.caption || `${listing.name} photo ${idx + 1}`} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
              </button>
            ))}
          </div>
        );
      })()}

      {Array.isArray(listing?.menu_items?.service_options) && listing.menu_items.service_options.length > 0 && (() => {
        const normalizedOpts = Array.from(new Set(
          listing.menu_items.service_options
            .map((raw) => {
              const s = String(raw || '').trim();
              if (!s) return '';
              if (/^(?:eat|dine)[\s-]?in$/i.test(s)) return 'Dine-In';
              if (/^(?:take[\s-]?out|takeout|pick[\s-]?up)$/i.test(s)) return 'Take-Out';
              if (/^deliver/i.test(s)) return 'Delivery';
              return s;
            })
            .filter(Boolean)
        ));
        if (!normalizedOpts.length) return null;
        return (
          <div className="flex flex-wrap items-center gap-2">
            {normalizedOpts.map((opt) => (
              <span key={opt} className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-black uppercase tracking-wider">
                {opt}
              </span>
            ))}
          </div>
        );
      })()}

      <MenuAccordion menuItems={listing?.menu_items} menuUpdatedAt={listing?.menu_updated_at} />

      {ownerPastListings.length > 0 && (() => {
        const totalArchivePages = Math.max(1, Math.ceil(ownerPastListings.length / ARCHIVE_PAGE_SIZE));
        const safeArchivePage = Math.min(Math.max(1, archivePage), totalArchivePages);
        const startIdx = (safeArchivePage - 1) * ARCHIVE_PAGE_SIZE;
        const pageItems = ownerPastListings.slice(startIdx, startIdx + ARCHIVE_PAGE_SIZE);
        return (
          <div className="pt-4 border-t border-gray-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-[#00008b]">
                  Claimed Business Owner Archive ({ownerPastListings.length} Previous Listings)
                </p>
                <p className="text-xs text-gray-500">
                  Only visible to your claimed business account — includes all previous events, specials, and deals posted by Admin, Crawler, or your account (10 per page).
                </p>
              </div>
              <Link to="/my-submissions" className="text-xs font-black text-[#00008b] hover:underline whitespace-nowrap">
                Manage in My Submissions &rarr;
              </Link>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {pageItems.map((it) => (
                <li key={it.id} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={detailPath(it)} state={fromState} className="text-sm font-black text-gray-900 hover:text-[#00008b] break-words block">
                      {it.title}
                    </Link>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {[shortDate(it) || it.event_date_label, it.price_text].filter(Boolean).join(' • ')} &bull; Archived
                    </p>
                  </div>
                  <Link to={detailPath(it)} state={fromState} className="text-xs font-black text-[#00008b] hover:underline shrink-0 whitespace-nowrap">
                    View &rarr;
                  </Link>
                </li>
              ))}
            </ul>
            {ownerPastListings.length > ARCHIVE_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs font-bold text-gray-600">
                  Showing {startIdx + 1}&ndash;{Math.min(startIdx + ARCHIVE_PAGE_SIZE, ownerPastListings.length)} of {ownerPastListings.length} (Page {safeArchivePage} of {totalArchivePages} &bull; 10 per page)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeArchivePage <= 1}
                    onClick={() => setArchivePage((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-xl border border-gray-300 text-xs font-black text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safeArchivePage >= totalArchivePages}
                    onClick={() => setArchivePage((p) => Math.min(totalArchivePages, p + 1))}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#00008b] text-white text-xs font-black hover:bg-blue-900 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {(page === 'business' || page === 'dining') && listing?.id && (
        <div className="pt-4 border-t border-gray-100 flex flex-col gap-4 bg-blue-50/50 rounded-2xl p-4 sm:p-5 border border-blue-100 w-full">
          <div className="w-full min-w-0">
            <p className="text-base font-black text-gray-900 break-words">Own or manage {listing?.name || businessName}?</p>
            <p className="text-sm text-gray-700 mt-1 break-words leading-relaxed">
              {alreadyClaimed
                ? 'Manage your listing, post free events or specials, and view your free traffic & click reports (subject to account verification) or full advertiser analytics.'
                : 'Claim this business to unlock free weekly & monthly view and click reports (subject to account verification), post free events, dining specials, or sales—or get full impression, view & click reporting as an advertiser.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full min-w-0">
            {listing?.id && (
              <button
                type="button"
                onClick={() => setClaimOpen(true)}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-black uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 ${
                  alreadyClaimed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-white hover:bg-gray-50 text-emerald-800 border-emerald-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{alreadyClaimed ? 'Verified Business' : 'Claim This Business'}</span>
              </button>
            )}
            <a
              href="/business/index.html"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-gray-50 text-[#00008b] border border-slate-300 text-xs font-black uppercase tracking-wider transition-colors inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Owner / Editor Sign In</span>
            </a>
            <Link
              to="/submission?tab=events"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-xs font-black uppercase tracking-wider transition-colors inline-flex items-center"
            >
              Post Free Special / Event
            </Link>
            <a
              href="/hamper/apply.html"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-gray-50 text-[#00008b] border border-blue-200 text-xs font-black uppercase tracking-wider transition-colors inline-flex items-center"
            >
              Join Welcome Hamper
            </a>
          </div>
        </div>
      )}
      <ClaimBusinessModal
        business={listing}
        isOpen={claimOpen}
        alreadyClaimed={alreadyClaimed}
        onClose={() => setClaimOpen(false)}
      />
    </section>
  );
}
