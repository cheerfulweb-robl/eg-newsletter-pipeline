import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import BusinessPanel from '../components/BusinessPanel';
import { SomethingChangedButton } from '../components/SomethingChangedModal';
import { trackedLink, detailPath, slugOrAliasFilter, PUBLIC_LISTING_COLUMNS, hasMerchantLink } from '../utils/links';
import {
  Utensils,
  MapPin,
  Phone,
  Clock,
  ExternalLink,
  Share2,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Sparkles,
  Copy,
  ChevronRight,
  Globe,
  AlertCircle
} from 'lucide-react';
import { formatPhoneNumber, formatDDMonthYYYY, isListingExpired } from '../services/discoveryService';
import { resolveCommunity, stripServiceTags, serviceTypesFor } from '../utils/communities';
import { coreBusinessSearchTerm, businessesMatch, apostropheTolerantLike } from '../utils/businessMatch';
import { resolveListingImage, getActiveSpecialNotice } from '../utils/listingImage';

const REGULAR_MENU_RE = /^(regular menu(\s*(&|•)\s*(local\s*)?dining\s*info)?|menu\s*&\s*(local\s*)?dining\s*info|no current special(s)?|regular menu\s*•\s*no current special(s)?|dining\s*listing)$/i;

function isRegularMenuTitle(t) {
  const clean = (stripServiceTags(t) || t || '').trim();
  return !clean || REGULAR_MENU_RE.test(clean);
}

function inferDiningServiceTypes(data, dirRow) {
  const out = [];
  const add = (st) => {
    if (st && !out.includes(st)) out.push(st);
  };
  const dirOpts = dirRow?.menu_items?.service_options;
  if (Array.isArray(dirOpts)) {
    for (const raw of dirOpts) {
      const s = String(raw || '').trim();
      if (/^(?:eat|dine)[\s-]?in$/i.test(s)) add('Eat In');
      else if (/^(?:take[\s-]?out|takeout|pick[\s-]?up)$/i.test(s)) add('Take Out');
      else if (/^deliver/i.test(s)) add('Delivery');
    }
  }
  if (data) {
    for (const s of serviceTypesFor(data)) add(s);
  }
  if (out.length > 0) return out;
  const blob = `${data?.business_name || dirRow?.name || ''} ${dirRow?.category || data?.category || ''} ${data?.title || ''} ${data?.summary || dirRow?.notes || ''}`.toLowerCase();
  const takeoutOnly = /\b(take[\s-]?out\s+only|delivery\s+only|catering\s+only)\b/.test(blob);
  if (!takeoutOnly) add('Eat In');
  add('Take Out');
  if (/\b(deliver|pizza|pizzeria|wings|sushi|chinese|thai|shawarma|subs|sub\b|indian|burger|takeout|take-out)\b/.test(blob)) {
    add('Delivery');
  }
  return out;
}

export default function DiningDetails() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || null;
  const [restaurant, setRestaurant] = useState(null);
  const [otherSpecials, setOtherSpecials] = useState([]);
  const [businessSlug, setBusinessSlug] = useState(null);
  const [businessDir, setBusinessDir] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    let alive = true;
    const bName = String(restaurant?.business_name || '').trim();
    const dirId = restaurant?.directory_listing_id || null;
    const curId = restaurant?.id || null;
    setBusinessSlug(null);
    setBusinessDir(null);
    setOtherSpecials([]);
    if (!dirId && bName.length < 2) return undefined;
    (async () => {
      try {
        const dirFullCols = 'id, slug, name, link, phone, community, location, image_url, default_image_url, image_expires_at, hours, special_notice, special_notice_expires_at, notes';
        const dirBaseCols = 'id, slug, name, link, phone, community, location, image_url, notes';
        const safeDirSelect = async (build) => {
          let res = await build(dirFullCols);
          if (res.error && /default_image_url|image_expires_at|hours|special_notice|special_notice_expires_at/.test(res.error.message || '')) {
            res = await build(dirBaseCols);
          }
          return res;
        };
        let row = null;
        if (dirId) {
          const { data } = await safeDirSelect((cols) => supabase.from('directory_listings').select(cols).eq('status', 'approved').eq('id', dirId).limit(1));
          if (data && data[0]) row = data[0];
        }
        if (!row && bName.length >= 2) {
          const pattern = apostropheTolerantLike(bName);
          const { data } = await safeDirSelect((cols) => supabase.from('directory_listings').select(cols).eq('status', 'approved').ilike('name', pattern).limit(1));
          if (data && data[0]) row = data[0];
          if (!row) {
            const coreBase = coreBusinessSearchTerm(bName);
            if (coreBase.length >= 3) {
              const sPat = apostropheTolerantLike(coreBase);
              const { data: fb } = await safeDirSelect((cols) => supabase.from('directory_listings').select(cols).eq('status', 'approved').ilike('name', `%${sPat}%`).limit(10));
              const hit = (fb || []).find((r) => businessesMatch(bName, r.name));
              if (hit) row = hit;
            }
          }
        }
        if (alive && row) {
          if (row.slug) setBusinessSlug(row.slug);
          setBusinessDir(row);
        }

        // Load all other active dining specials for this restaurant so they display together at the top
        if (bName.length >= 3 || row?.id || dirId) {
          const coreBase = coreBusinessSearchTerm(row?.name || bName);
          const fuzzyBase = apostropheTolerantLike(coreBase.length >= 3 ? coreBase : bName);
          const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
          const resolvedDirId = row?.id || dirId || null;
          let sq = supabase
            .from('vendor_events')
            .select('id, slug, title, category, business_name, event_date_label, event_start_date, expires_after, date_type, recurrence_rule, price_text, summary, directory_listing_id')
            .eq('status', 'approved')
            .in('category', ['dining', 'restaurant', 'food_and_drink', 'dining_deals'])
            .or(`expires_after.is.null,expires_after.gte.${today}`)
            .order('event_start_date', { ascending: true, nullsFirst: false })
            .limit(20);
          if (resolvedDirId && fuzzyBase) {
            sq = sq.or(`directory_listing_id.eq.${resolvedDirId},business_name.ilike.%${fuzzyBase}%`);
          } else if (resolvedDirId) {
            sq = sq.eq('directory_listing_id', resolvedDirId);
          } else {
            sq = sq.ilike('business_name', `%${fuzzyBase}%`);
          }
          if (curId && !restaurant?._fromDirectoryOnly) sq = sq.neq('id', curId);
          let { data: spRows, error: spErr } = await sq;
          if (spErr && /directory_listing_id/.test(spErr.message || '')) {
            let fbq = supabase
              .from('vendor_events')
              .select('id, slug, title, category, business_name, event_date_label, event_start_date, expires_after, date_type, recurrence_rule, price_text, summary')
              .eq('status', 'approved')
              .in('category', ['dining', 'restaurant', 'food_and_drink', 'dining_deals'])
              .or(`expires_after.is.null,expires_after.gte.${today}`)
              .ilike('business_name', `%${fuzzyBase}%`)
              .order('event_start_date', { ascending: true, nullsFirst: false })
              .limit(20);
            if (curId && !restaurant?._fromDirectoryOnly) fbq = fbq.neq('id', curId);
            ({ data: spRows } = await fbq);
          }
          if (alive && Array.isArray(spRows)) {
            const refName = row?.name || bName;
            setOtherSpecials(spRows.filter((s) =>
              !isRegularMenuTitle(s.title) &&
              !isListingExpired(s) &&
              ((resolvedDirId && s.directory_listing_id && s.directory_listing_id === resolvedDirId) || businessesMatch(refName, s.business_name) || businessesMatch(bName, s.business_name))
            ));
          }
        }
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, [restaurant?.id, restaurant?.business_name, restaurant?.directory_listing_id, restaurant?._fromDirectoryOnly]);

  useEffect(() => {
    let isMounted = true;

    async function loadListing() {
      if (!slug) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setNotFound(false);

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
        const runVeSelect = async (onlyApproved) => {
          const buildQ = (cols) => {
            let q = supabase.from('vendor_events').select(cols);
            q = isUuid ? q.eq('id', slug) : q.or(slugOrAliasFilter(slug));
            if (onlyApproved) q = q.eq('status', 'approved').order('event_start_date', { ascending: false, nullsFirst: false });
            return q.limit(5);
          };
          let res = await buildQ(`${PUBLIC_LISTING_COLUMNS}, image_expires_at`);
          if (res.error && /image_expires_at/.test(res.error.message || '')) {
            res = await buildQ(PUBLIC_LISTING_COLUMNS);
          }
          return res;
        };

        // Try approved first
        const { data: rows } = await runVeSelect(true);
        let data = Array.isArray(rows)
          ? (rows.find((r) => isRegularMenuTitle(r.title) || !isListingExpired(r)) || null)
          : null;

        // Fallback: If not found under approved (e.g. testing right after submission), check by slug/id
        if (!data) {
          const fbRes = await runVeSelect(false);
          if (Array.isArray(fbRes.data)) {
            data = fbRes.data.find((r) => isRegularMenuTitle(r.title) || !isListingExpired(r)) || null;
          }
        }

        if (!data && !isUuid && isMounted) {
          const { data: redir } = await supabase
            .from('listing_redirects')
            .select('target_slug, target_kind')
            .eq('old_slug', slug)
            .maybeSingle();
          if (redir?.target_slug && isMounted) {
            const base = redir.target_kind === 'businesses' ? '/businesses' : redir.target_kind === 'dining' ? '/dining' : redir.target_kind === 'sales' ? '/sales' : '/events';
            navigate(`${base}/${redir.target_slug}`, { replace: true });
            return;
          }
          let dirRes = await supabase
            .from('directory_listings')
            .select('id, slug, name, category, community, location, phone, link, image_url, default_image_url, image_expires_at, hours, special_notice, special_notice_expires_at, notes')
            .eq('status', 'approved')
            .or(slugOrAliasFilter(slug))
            .limit(1)
            .maybeSingle();
          if (dirRes.error && /default_image_url|image_expires_at|hours|special_notice|special_notice_expires_at/.test(dirRes.error.message || '')) {
            dirRes = await supabase
              .from('directory_listings')
              .select('id, slug, name, category, community, location, phone, link, image_url, notes')
              .eq('status', 'approved')
              .or(slugOrAliasFilter(slug))
              .limit(1)
              .maybeSingle();
          }
          const dirRow = dirRes.data;
          if (dirRow && isMounted) {
            const corePat = apostropheTolerantLike(coreBusinessSearchTerm(dirRow.name));
            const { data: veRows } = await supabase
              .from('vendor_events')
              .select('slug, title, business_name, category, event_start_date, expires_after, event_date_label, date_type, recurrence_rule')
              .eq('status', 'approved')
              .in('category', ['dining', 'restaurant', 'food_and_drink', 'dining_deals'])
              .ilike('business_name', `%${corePat}%`)
              .limit(15);
            const veRow = Array.isArray(veRows)
              ? veRows.find((r) => r.slug && !isRegularMenuTitle(r.title) && !isListingExpired(r) && businessesMatch(dirRow.name, r.business_name))
              : null;
            if (veRow?.slug && isMounted) {
              navigate(`/dining/${veRow.slug}`, { replace: true });
              return;
            }
            data = {
              id: dirRow.id,
              slug: dirRow.slug || slug,
              directory_listing_id: dirRow.id,
              business_name: String(dirRow.name || 'Local Restaurant').replace(/\bQv\b/g, 'QV'),
              title: 'Regular Menu • No Current Specials',
              category: 'dining',
              community: dirRow.community || '',
              location: dirRow.location || 'East Gwillimbury, ON',
              contact_phone: dirRow.phone || '',
              image_url: dirRow.image_url || null,
              default_image_url: dirRow.default_image_url || null,
              image_expires_at: dirRow.image_expires_at || null,
              summary: dirRow.notes || '',
              link: dirRow.link || '',
              status: 'approved',
              _fromDirectoryOnly: true,
              _dirRow: dirRow,
            };
          }
        }

        if (data && isMounted) {
          if (!data._fromDirectoryOnly) {
            const canonical = detailPath(data);
            if (canonical !== window.location.pathname) {
              navigate(canonical, { replace: true });
              return;
            }
          }
          const sTypes = inferDiningServiceTypes(data, data._dirRow || null);

          // Extract phone
          const phoneMatch = data.summary?.match(/(?:📞|Phone:?)\s*([0-9\-\(\)\s\.\+]{7,})/i);
          const rawPhone = data.contact_phone || (phoneMatch ? phoneMatch[1].trim() : '');
          const formattedPhone = formatPhoneNumber(rawPhone);

          // Extract community
          const comm = resolveCommunity(data.community, data.location);

          // Clean image URL
          let cleanImg = null;
          if (data.image_url) {
            cleanImg = data.image_url.replace(/^pending:/, '').trim();
          }

          const parsed = {
            id: data.id,
            slug: data.slug || data.id,
            directory_listing_id: data.directory_listing_id || null,
            business_name: String(data.business_name || 'Local Restaurant').replace(/\bQv\b/g, 'QV'),
            title: data.title || 'Dining Feature',
            category: data.category || 'dining',
            service_types: sTypes,
            community: comm,
            location: data.location || 'East Gwillimbury, ON',
            phone: formattedPhone,
            email: data.submitter_email || '',
            contact_name: data.contact_name || '',
            image_url: cleanImg,
            image_expires_at: data.image_expires_at || null,
            default_image_url: data.default_image_url || data._dirRow?.default_image_url || null,
            event_start_date: data.event_start_date,
            expires_after: data.expires_after,
            event_date_label: data.event_date_label || '',
            summary: data.summary || '',
            link: data.link || '',
            status: data.status,
            _fromDirectoryOnly: Boolean(data._fromDirectoryOnly)
          };

          setRestaurant(parsed);

          // Update page title
          document.title = `${parsed.business_name} - Dining Guide | Welcome East Gwillimbury`;

          // Track impression if approved
          try {
            await supabase.rpc('increment_listing_impression', {
              target_table: data._fromDirectoryOnly ? 'directory_listings' : 'vendor_events',
              target_id: data.id
            });
          } catch (_) {}
        } else if (isMounted) {
          setNotFound(true);
        }
      } catch (err) {
        console.error('Error loading dining detail:', err);
        if (isMounted) setNotFound(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadListing();

    return () => {
      isMounted = false;
    };
  }, [slug, navigate]);

  // Social sharing helpers
  const shareUrl = typeof window !== 'undefined' ? window.location.href : `https://welcomeeg.ca/dining/${slug}`;
  const shareTitle = restaurant
    ? `${restaurant.business_name} – ${stripServiceTags(restaurant.title)} | Welcome East Gwillimbury Dining`
    : 'Welcome East Gwillimbury Dining Special';
  const shareText = restaurant
    ? `Check out ${restaurant.business_name} in East Gwillimbury: ${stripServiceTags(restaurant.title)}!`
    : 'Discover verified dining specials across East Gwillimbury.';

  const handleCopyLink = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  const handleNativeShare = () => {
    if (navigator?.share) {
      navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl
      }).catch(() => {});
    } else {
      handleCopyLink();
    }
  };

  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const twitterShareUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareTitle)}`;
  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
  const whatsAppShareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareTitle + ' ' + shareUrl)}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 py-16 px-4 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-900 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-600 font-medium">Loading dining description...</p>
        </div>
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="min-h-screen bg-slate-50 py-16 px-4">
        <div className="max-w-2xl mx-auto bg-white rounded-3xl p-8 border border-slate-200 shadow-sm text-center">
          <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-4 text-amber-600">
            <Utensils className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Dining Special Not Found</h1>
          <p className="text-slate-600 mb-6">
            This dining special or restaurant listing may have ended, expired, or been updated.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/dining"
              className="px-6 py-2.5 bg-[#00008b] text-white rounded-xl font-bold hover:bg-blue-900 transition-colors inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Explore All Dining</span>
            </Link>
            <a
              href="/submission?tab=dining"
              className="px-6 py-2.5 bg-slate-100 text-slate-800 rounded-xl font-bold hover:bg-slate-200 transition-colors inline-flex items-center gap-2"
            >
              <span>Submit Restaurant Listing</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const cleanOfferTitle = stripServiceTags(restaurant.title) || restaurant.title;
  const isNoCurrentSpecial = isRegularMenuTitle(cleanOfferTitle) && otherSpecials.length === 0;
  const effectivePhone = restaurant.phone || (businessDir?.phone ? formatPhoneNumber(businessDir.phone) : '');
  const effectiveCommunity = (restaurant.community && !/^east gwillimbury$/i.test(restaurant.community))
    ? restaurant.community
    : (businessDir?.community || restaurant.community || 'East Gwillimbury');
  const effectiveLocation = (restaurant.location && !/^east gwillimbury(,\s*on)?$/i.test(restaurant.location))
    ? restaurant.location
    : (businessDir?.location || restaurant.location || 'East Gwillimbury, ON');
  const effectiveImage = resolveListingImage(restaurant, businessDir, null, { allowPending: true });
  const effectiveSummary = restaurant.summary || businessDir?.notes || '';
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.business_name} ${effectiveLocation}`)}`;
  const hasOwnLink = hasMerchantLink(restaurant.link);
  const hasDirLink = Boolean(businessDir && hasMerchantLink(businessDir.link));
  const effectiveOutHref = hasOwnLink
    ? (trackedLink(restaurant._fromDirectoryOnly ? 'directory' : 'listing', restaurant.id, 'dining-details') || restaurant.link)
    : hasDirLink
    ? (trackedLink('directory', businessDir.id, 'dining-details') || businessDir.link)
    : null;
  const toBusinessState = {
    from: {
      path: `${location.pathname}${location.search}`,
      label: cleanOfferTitle || restaurant.business_name,
      sectionPath: '/dining',
      sectionLabel: 'Dining',
    },
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-[1440px] min-w-0 mx-auto">
        
        {/* Navigation Breadcrumb & Back Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          {from?.path ? (
            <Link
              to={from.path}
              className="inline-flex items-center gap-2 text-[#00008b] hover:text-blue-800 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs hover:shadow transition-all"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[240px] sm:max-w-[360px]">Back to {from.label || 'previous page'}</span>
            </Link>
          ) : (
            <Link
              to="/dining"
              className="inline-flex items-center gap-2 text-[#00008b] hover:text-blue-800 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs hover:shadow transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dining Guide</span>
            </Link>
          )}

          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0 max-w-full">
            <Link to="/" className="hover:text-blue-900 shrink-0">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <Link to="/dining" className="hover:text-blue-900 shrink-0">Dining</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {businessSlug ? (
              <Link to={`/businesses/${businessSlug}`} state={toBusinessState} className="text-[#00008b] hover:underline font-bold min-w-0 max-w-full break-words">
                {restaurant.business_name}
              </Link>
            ) : (
              <span className="text-slate-800 font-bold min-w-0 max-w-full break-words">{restaurant.business_name}</span>
            )}
            {cleanOfferTitle && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-800 font-bold min-w-0 max-w-[260px] truncate">
                  {isNoCurrentSpecial ? 'Regular Menu • No Current Specials' : cleanOfferTitle}
                </span>
              </>
            )}
          </nav>
        </div>

        {/* Main Card Container */}
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': ['LocalBusiness', 'FoodEstablishment'],
            name: restaurant.business_name,
            description: effectiveSummary || restaurant.title,
            url: `https://welcomeeg.ca/dining/${restaurant.slug}`,
            telephone: effectivePhone || undefined,
            image: effectiveImage || undefined,
            address: {
              '@type': 'PostalAddress',
              streetAddress: effectiveLocation || 'East Gwillimbury, ON',
              addressLocality: effectiveCommunity || 'East Gwillimbury',
              addressRegion: 'ON',
              addressCountry: 'CA',
            },
          })}
        </script>
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          
          {/* Header Bar with Service Badges & Quick Actions */}
          <div className="p-5 sm:p-8 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/20">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="py-1 px-3 inline-flex items-center justify-center text-center text-xs font-bold uppercase tracking-wider text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
                <Utensils className="w-3.5 h-3.5 mr-1.5 inline" />
                Local Dining
              </span>
              <span className="py-1 px-3 inline-flex items-center justify-center text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg">
                <MapPin className="w-3.5 h-3.5 mr-1 text-slate-400 inline" />
                {effectiveCommunity}
              </span>
              {restaurant.service_types.map(st => (
                <span
                  key={st}
                  className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border ${
                    st === 'Eat In'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : st === 'Take Out'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : 'bg-blue-100 text-blue-900 border-blue-300'
                  }`}
                >
                  {st === 'Eat In' ? 'Dine-In' : st}
                </span>
              ))}
              <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                ✓ Verified Restaurant
              </span>
            </div>

            <div className="text-xs uppercase tracking-wider font-extrabold text-blue-900 mb-1">
              Restaurant / Establishment
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-slate-950 tracking-tight leading-tight break-words">
              {businessSlug ? (
                <Link to={`/businesses/${businessSlug}`} state={toBusinessState} className="hover:text-[#00008b] hover:underline">
                  {restaurant.business_name}
                </Link>
              ) : restaurant.business_name}
            </h1>
            {restaurant.venue_name && restaurant.venue_name !== restaurant.business_name && (
              <p className="text-sm font-bold text-slate-700 mt-1">
                Hosted at <span className="text-slate-950">{restaurant.venue_name}</span>
              </p>
            )}
            <p className="text-lg sm:text-2xl font-bold text-amber-900 mt-1.5">
              {isNoCurrentSpecial ? 'Regular Menu • No Current Specials' : cleanOfferTitle}
            </p>

            {/* 1-Tap Quick-Action Row */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {effectivePhone && (
                <a
                  href={`tel:${effectivePhone.replace(/[^0-9]/g, '')}`}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call {effectivePhone}</span>
                </a>
              )}
              <a
                href={gmapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-green-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Directions &amp; Reviews</span>
              </a>
              {effectiveOutHref ? (
                <a
                  href={effectiveOutHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Menu &bull; Website</span>
                </a>
              ) : (
                <span className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  <span>No website listed</span>
                </span>
              )}
              <button
                type="button"
                onClick={handleNativeShare}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedShare ? 'Copied!' : 'Share'}</span>
              </button>
            </div>
          </div>

          {/* 50% / 50% 2-column row on tablet & desktop (image left 50%, description + logistics right 50%; other specials/submission blurb full-width below) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-5 sm:p-8 border-b border-slate-100 items-start">
            <aside className="w-full min-w-0 order-2 sm:order-none sm:col-start-1 sm:row-start-1">
              <div className="relative group">
                <img
                  src={effectiveImage || '/placeholder-500x500.jpg'}
                  alt={effectiveImage ? `${restaurant.business_name} - ${cleanOfferTitle}` : `${restaurant.business_name} (no photo provided)`}
                  onClick={effectiveImage ? () => window.open(effectiveImage, '_blank', 'noopener,noreferrer') : undefined}
                  title={effectiveImage ? 'Click to view full-size image in a new window' : undefined}
                  className={`block w-full aspect-square object-contain sm:object-cover rounded-2xl border border-slate-200 shadow-sm bg-slate-100 ${effectiveImage ? 'cursor-pointer hover:opacity-95 transition-opacity' : ''}`}
                  loading="lazy"
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/placeholder-500x500.jpg')) e.currentTarget.src = '/placeholder-500x500.jpg';
                  }}
                />
                {effectiveImage && (
                  <button
                    type="button"
                    onClick={() => window.open(effectiveImage, '_blank', 'noopener,noreferrer')}
                    className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/75 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                    title="Open full-size image in new window"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Full Size</span>
                  </button>
                )}
              </div>
              {(() => {
                const activeGallery = (Array.isArray(restaurant.gallery_urls) ? restaurant.gallery_urls : [])
                  .map((it) => (typeof it === 'string' ? { url: it, active: true, caption: '' } : it))
                  .filter((it) => it && it.url && it.active !== false)
                  .slice(0, 6);
                if (!activeGallery.length) return null;
                return (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    {activeGallery.map((it, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => window.open(it.url, '_blank', 'noopener,noreferrer')}
                        className="aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 hover:border-[#00008b] cursor-pointer"
                        title={it.caption || 'Click to view full size'}
                      >
                        <img src={it.url} alt={it.caption || `${restaurant.business_name} photo ${idx + 2}`} loading="lazy" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                );
              })()}
            </aside>

            <div className="min-w-0 space-y-5 order-1 sm:order-none sm:col-start-2 sm:row-start-1">
              {/* 1. Full Description & Details (First in right column) */}
              {(() => {
                const noticeSrc = businessDir || restaurant?._dirRow || restaurant;
                const activeNotice = getActiveSpecialNotice(noticeSrc);
                const bizHours = String(noticeSrc?.hours || '').trim();
                return (
                  <>
                    {activeNotice && (
                      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 sm:p-5 space-y-1.5 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                            <span>Special Hours &amp; Notice</span>
                          </p>
                          {noticeSrc?.special_notice_expires_at && (
                            <span className="text-xs font-bold text-amber-800">
                              Through {noticeSrc.special_notice_expires_at}
                            </span>
                          )}
                        </div>
                        <p className="text-sm sm:text-base font-semibold text-amber-950 leading-relaxed whitespace-pre-line">
                          {activeNotice}
                        </p>
                      </div>
                    )}
                    {bizHours && (
                      <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 flex items-start gap-2.5 text-sm sm:text-base text-slate-800">
                        <Clock className="w-4 h-4 text-[#00008b] shrink-0 mt-1" />
                        <span><strong className="text-[#00008b]">Hours:</strong> {bizHours}</span>
                      </div>
                    )}
                  </>
                );
              })()}
              {(!isNoCurrentSpecial || effectiveSummary) && (
                <div>
                  <h2 className="text-lg font-bold text-slate-950 mb-2.5 flex items-center gap-2">
                    <Utensils className="w-5 h-5 text-[#00008b]" />
                    <span>{isNoCurrentSpecial ? `About ${restaurant.business_name}` : 'Full Description & Details'}</span>
                  </h2>
                  <div className="prose prose-slate max-w-none text-slate-700 text-base leading-relaxed whitespace-pre-line bg-slate-50/70 p-4 sm:p-5 rounded-2xl border border-slate-200">
                    {effectiveSummary || 'No additional description provided.'}
                  </div>
                </div>
              )}

              {/* 2. Compact 3-Item Logistics Grid (in right column) */}
              <div className="grid grid-cols-1 gap-3.5 bg-slate-50/60 p-4 rounded-2xl border border-slate-200/80">
                {!isNoCurrentSpecial && (
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">Dates &amp; Schedule</div>
                      <div className="text-base font-semibold text-slate-900 mt-0.5">
                        {restaurant.event_date_label || (restaurant.expires_after ? `Valid until ${formatDDMonthYYYY(restaurant.expires_after)}` : 'Ongoing Special')}
                      </div>
                      {restaurant.event_start_date && (
                        <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Starts: {formatDDMonthYYYY(restaurant.event_start_date)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Address */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">Address</div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">{effectiveLocation}</div>
                    <a
                      href={gmapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-green-800 hover:underline mt-1.5"
                    >
                      <span>Directions &amp; Reviews</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Phone Number */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">Phone Number</div>
                    {effectivePhone ? (
                      <>
                        <div className="text-base font-bold text-emerald-900 mt-0.5">
                          <a href={`tel:${effectivePhone.replace(/[^0-9]/g, '')}`} className="hover:underline">
                            {effectivePhone}
                          </a>
                        </div>
                        <a
                          href={`tel:${effectivePhone.replace(/[^0-9]/g, '')}`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:underline mt-1.5"
                        >
                          <span>Click to Call Restaurant</span>
                          <Phone className="w-3 h-3" />
                        </a>
                      </>
                    ) : (
                      <div className="text-sm text-slate-500 mt-1 italic">Phone available upon request</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Menu / Website Link */}
              {effectiveOutHref && (
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-blue-50/60 border border-blue-200">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#00008b] text-white flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-wider font-bold text-blue-900">Official Webpage</div>
                      <div className="text-sm font-semibold text-slate-800">Visit restaurant website &amp; menu</div>
                    </div>
                  </div>
                  <a
                    href={effectiveOutHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors"
                  >
                    <span>Visit Menu &bull; Website</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>

            {/* Full-width row below 2-column image & info row: Other Current Dining Specials OR "No Current Specials" Submission Blurb */}
            {(otherSpecials.length > 0 || isNoCurrentSpecial) && (
              <div className="min-w-0 space-y-5 order-3 sm:order-none sm:col-span-2 sm:col-start-1 sm:row-start-2">
                {otherSpecials.length > 0 && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-sm font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Also Available at {restaurant.business_name} ({otherSpecials.length} More {otherSpecials.length === 1 ? 'Special' : 'Specials'})</span>
                      </h3>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {otherSpecials.map((sp) => {
                        const spTitle = stripServiceTags(sp.title) || sp.title;
                        const spSchedule = [sp.event_date_label, sp.price_text].filter(Boolean).join(' • ');
                        return (
                          <Link
                            key={sp.id}
                            to={detailPath(sp)}
                            className="block p-3.5 rounded-xl bg-white border border-amber-200/90 hover:border-[#00008b] shadow-2xs transition-all group"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="text-base font-extrabold text-slate-950 group-hover:text-[#00008b] break-words">
                                  &#9733; {spTitle}
                                </div>
                                {spSchedule && (
                                  <div className="text-xs font-semibold text-amber-900 mt-0.5">
                                    {spSchedule}
                                  </div>
                                )}
                                {sp.summary && (
                                  <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                                    {sp.summary}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 text-xs font-black text-[#00008b] group-hover:underline mt-0.5">
                                View Special &rarr;
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isNoCurrentSpecial && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-white text-slate-700 border border-slate-200">
                        Regular Menu &bull; No Current Specials
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-black text-slate-950">
                      How to Submit a Dining Special or Menu
                    </h2>
                    <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                      We don&apos;t have a current special posted for <strong>{restaurant.business_name}</strong> right now. Restaurant owners, staff, or local patrons can share one in seconds:
                    </p>
                    <ul className="text-sm text-slate-700 space-y-2 leading-relaxed list-disc pl-5">
                      <li>
                        <strong>Take a Picture or Screenshot:</strong> Snap a quick photo of a <strong>menu</strong>, <strong>specials board</strong>, or a screenshot of a <strong>Facebook or Instagram post</strong>.
                      </li>
                      <li>
                        <strong>Upload &amp; Submit:</strong> Open our quick dining submission form, attach the photo (or paste the menu/post link and details), and choose the dates or weekly schedule.
                      </li>
                      <li>
                        <strong>Fast Local Verification:</strong> Confirm via email so our team can verify and publish it to the Dining Guide &amp; community newsletter.
                      </li>
                    </ul>
                    <div className="pt-1">
                      <Link
                        to="/submission?tab=dining"
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-xs sm:text-sm font-black uppercase tracking-wider transition-colors shadow-xs"
                      >
                        <span>+ Submit Dining Special or Menu Photo</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Social Sharing Section */}
          <div className="p-6 sm:p-8 bg-gradient-to-r from-slate-50 via-white to-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-blue-700" />
                  <span>Share This Dining Listing</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Invite friends, share on social media, or spread the word to support local East Gwillimbury dining.
                </p>
              </div>

              {/* Native share sheet if mobile */}
              {typeof navigator !== 'undefined' && navigator.share && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors inline-flex items-center gap-2"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share via Device</span>
                </button>
              )}
            </div>

            {/* Sharing Buttons Bar */}
            <div className="flex flex-wrap items-center gap-2.5">
              
              {/* Facebook */}
              <a
                href={facebookShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1464cc] text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition-all"
                title="Share on Facebook"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                </svg>
                <span>Facebook</span>
              </a>

              {/* X / Twitter */}
              <a
                href={twitterShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition-all"
                title="Share on X"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 23.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>X / Post</span>
              </a>

              {/* LinkedIn */}
              <a
                href={linkedInShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#0A66C2] hover:bg-[#084e96] text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition-all"
                title="Share on LinkedIn"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                </svg>
                <span>LinkedIn</span>
              </a>

              {/* WhatsApp */}
              <a
                href={whatsAppShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1faa4f] text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition-all"
                title="Share on WhatsApp"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                </svg>
                <span>WhatsApp</span>
              </a>

              {/* Copy Link Button */}
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-2 border border-slate-300 shadow-xs transition-all"
              >
                {copiedShare ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700 font-extrabold">Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-600" />
                    <span>Copy Direct Link</span>
                  </>
                )}
              </button>

            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Notice outdated hours or changed specials?</span>
              <SomethingChangedButton
                itemTitle={restaurant.title || restaurant.business_name}
                businessName={restaurant.business_name}
                category="dining"
              />
            </div>
          </div>

          {/* Action Footer */}
          <div className="p-6 sm:p-8 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-wider font-extrabold text-amber-400">Welcome East Gwillimbury Dining</div>
              <div className="text-sm text-slate-300">Are you a restaurant owner in East Gwillimbury? Publish your specials free.</div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/dining"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors"
              >
                &larr; All Restaurants
              </Link>
              <a
                href="/submission?tab=dining"
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black uppercase tracking-wider transition-colors shadow-xs"
              >
                Submit Dining Listing &rarr;
              </a>
            </div>
          </div>

        </div>

        {/* The business's page and its other current offers */}
        {restaurant.business_name && restaurant.business_name !== 'Local Restaurant' && <BusinessPanel event={restaurant} page="dining" hideDiningSpecials />}

      </div>
    </div>
  );
}
