import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { SITE_NAME } from '../config/siteConfig';
import { ArrowLeft, ChevronRight, LogIn } from 'lucide-react';
import { supabase } from '../supabaseClient';
import BusinessPanel from '../components/BusinessPanel';
import { SomethingChangedButton } from '../components/SomethingChangedModal';
import { isUuid, slugOrAliasFilter } from '../utils/links';
import { isListingExpired } from '../services/discoveryService';

// Business page (v61): /businesses/<name>
// Directory details (address, Google Map, phone, click-tracked website) and the
// business's upcoming events, dining specials and sales.

function normalizeBusinessDisplayName(name) {
  return String(name || '').replace(/\bQv\b/g, 'QV');
}

export default function BusinessPage() {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from || null;
  const [listing, setListing] = useState(null);
  const [state, setState] = useState('loading'); // loading | ok | missing

  useEffect(() => {
    let alive = true;
    setState('loading');
    (async () => {
      const baseCols = 'id, slug, name, category, community, location, phone, link, listing_type, notes, image_url';
      const optCols = ['gallery_urls', 'menu_items', 'menu_updated_at', 'default_image_url', 'image_expires_at', 'hours', 'special_notice', 'special_notice_expires_at'];
      const runSelect = (cols) => {
        let q = supabase.from('directory_listings').select(cols).eq('status', 'approved');
        q = isUuid(slug) ? q.eq('id', slug) : q.or(slugOrAliasFilter(slug));
        return q.limit(1);
      };
      let { data, error } = await runSelect(`${baseCols}, ${optCols.join(', ')}`);
      if (error && /menu_items|menu_updated_at|gallery_urls|default_image_url|image_expires_at|hours|special_notice|special_notice_expires_at/.test(error.message || '')) {
        const remaining = optCols.filter((c) => !String(error.message || '').includes(c));
        const res = await runSelect(remaining.length ? `${baseCols}, ${remaining.join(', ')}` : baseCols);
        data = res.data;
        if (res.error && remaining.length) {
          ({ data } = await runSelect(baseCols));
        }
      }
      if (!alive) return;
      let row = data && data[0];
      if (!row && !isUuid(slug)) {
        const { data: redir } = await supabase
          .from('listing_redirects')
          .select('target_slug, target_kind')
          .eq('old_slug', slug)
          .maybeSingle();
        if (!alive) return;
        if (redir?.target_slug) {
          const base = redir.target_kind === 'businesses' ? '/businesses' : redir.target_kind === 'dining' ? '/dining' : redir.target_kind === 'sales' ? '/sales' : '/events';
          navigate(`${base}/${redir.target_slug}`, { replace: true });
          return;
        }
        const { data: veRow } = await supabase
          .from('vendor_events')
          .select('slug, category, title, event_start_date, expires_after, event_date_label, date_type, recurrence_rule')
          .eq('status', 'approved')
          .or(slugOrAliasFilter(slug))
          .limit(1)
          .maybeSingle();
        if (!alive) return;
        if (veRow?.slug && !isListingExpired(veRow)) {
          const cat = String(veRow.category || '').toLowerCase();
          const base = ['dining', 'restaurant', 'food_and_drink', 'dining_deals'].includes(cat)
            ? '/dining'
            : ['sale', 'sales', 'local_sales', 'special_sale', 'sales_deal'].includes(cat)
            ? '/sales'
            : '/events';
          navigate(`${base}/${veRow.slug}`, { replace: true });
          return;
        }
      }
      if (!row) { setState('missing'); return; }
      if (row.slug && row.slug !== slug) { navigate(`/businesses/${row.slug}`, { replace: true }); return; }
      row = { ...row, name: normalizeBusinessDisplayName(row.name) };
      setListing(row);
      setState('ok');
      document.title = `${row.name} | ${SITE_NAME}`;
      Promise.resolve(supabase.rpc('increment_listing_impression', { target_table: 'directory_listings', target_id: row.id })).catch(() => {});
    })();
    return () => { alive = false; };
  }, [slug, navigate]);

  const isDiningBusiness = /(dining|restaurant|bakery|cafe|café|bistro|pub|grill|pizzeria|pizza|diner|eatery|food|bar|brewery|winery|catering|deli|ice\s+cream)/i.test(String(listing?.category || '')) || (
    (!listing?.category || /^local business$/i.test(String(listing?.category || '').trim())) &&
    /\b(restaurant|bistro|pub|bar\s*&\s*grill|bar\s+and\s+grill|tap\s*&\s*kitchen|kitchen\s*\+\s*grill|pizzeria|pizza|diner|eatery|cafe|café|bakery|cakery|roastery|sushi|shawarma|bagel|schnitzel|catering|fine\s+foods|brewery|winery|ice\s+cream|gelato|deli|trattoria)\b/i.test(String(listing?.name || ''))
  );
  const defaultSectionPath = isDiningBusiness ? '/dining' : '/directory';
  const defaultSectionLabel = isDiningBusiness ? 'Dining' : 'Businesses';
  const sectionPath = from?.sectionPath || defaultSectionPath;
  const sectionLabel = from?.sectionLabel || defaultSectionLabel;

  return (
    <div className="max-w-[1440px] mx-auto w-full px-4 md:px-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {from?.path ? (
            <Link
              to={from.path}
              className="inline-flex items-center gap-2 text-[#00008b] hover:text-blue-800 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs hover:shadow transition-all min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[240px] sm:max-w-[360px]">Back to {from.label || 'previous page'}</span>
            </Link>
          ) : isDiningBusiness ? (
            <Link
              to="/dining"
              className="inline-flex items-center gap-2 text-[#00008b] hover:text-blue-800 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs hover:shadow transition-all min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back to Dining Guide</span>
            </Link>
          ) : (
            <Link
              to="/directory"
              className="inline-flex items-center gap-2 text-[#00008b] hover:text-blue-800 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs hover:shadow transition-all min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>All businesses</span>
            </Link>
          )}
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0 max-w-full">
            <Link to="/" className="hover:text-blue-900 shrink-0">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <Link to={sectionPath} className="hover:text-blue-900 shrink-0">{sectionLabel}</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-slate-800 font-bold min-w-0 max-w-full break-words">{listing?.name || 'Business'}</span>
          </nav>
        </div>
        {state === 'ok' && listing && (
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/business/index.html"
              className="inline-flex items-center gap-2 text-[#00008b] hover:text-blue-800 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs hover:shadow transition-all min-h-[44px]"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Owner / Editor Sign In</span>
            </a>
            <SomethingChangedButton
              itemTitle={listing.name}
              businessName={listing.name}
              category="business"
            />
          </div>
        )}
      </div>

      {state === 'loading' && <p className="text-sm text-gray-500">Loading&hellip;</p>}

      {state === 'missing' && (
        <div className="bg-white rounded-3xl border border-gray-200 p-8 text-center">
          <h1 className="text-xl font-black text-gray-900">Business not found</h1>
          <p className="text-sm text-gray-600 mt-1">It may have moved or been removed from the directory.</p>
          <Link to="/directory" className="inline-block mt-3 text-sm font-black text-[#00008b] hover:underline">Browse all businesses &rarr;</Link>
        </div>
      )}

      {state === 'ok' && listing && (
        <>
          <script type="application/ld+json">
            {JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'LocalBusiness',
              name: listing.name,
              description: (listing.notes || '').trim() || undefined,
              url: `https://welcomeeg.ca/businesses/${listing.slug || slug}`,
              sameAs: listing.link && !/^https?:\/\/(www\.)?welcomeeg\.ca(\/|$)/i.test(listing.link) ? listing.link : undefined,
              telephone: listing.phone || undefined,
              address: {
                '@type': 'PostalAddress',
                streetAddress: listing.location || `${listing.community || 'East Gwillimbury'}, ON`,
                addressLocality: listing.community || 'East Gwillimbury',
                addressRegion: 'ON',
                addressCountry: 'CA',
              },
            })}
          </script>
          <p className="text-[11px] font-black uppercase tracking-wider text-[#00008b]">{listing.category || 'Local business'}</p>
          <h1 className="text-3xl sm:text-4xl font-black text-gray-900 tracking-tight break-words">{listing.name}</h1>
          {listing.community && <p className="text-sm text-gray-600 mt-1">{listing.community}</p>}
          <BusinessPanel listing={listing} page="business" />
        </>
      )}
    </div>
  );
}
