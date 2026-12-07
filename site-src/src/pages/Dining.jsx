import React, { useState, useEffect, useMemo } from 'react';
import { filterByQuery, extractMenuSearchText } from '../utils/fuzzySearch.js';
import { PUBLIC_LISTING_COLUMNS, notEndedFilter } from '../utils/links';
import { resolveBusinessImage, resolveListingImage } from '../utils/listingImage';
import { CARD_SHELL_CLASS, getCardStripeClass } from '../utils/cardStyles';
import { ThinkingInline, ThinkingCard } from '../components/ThinkingStatus';
import ZeroResultRescue from '../components/ZeroResultRescue';



import { Link, useSearchParams } from 'react-router-dom';



import { supabase } from '../supabaseClient';



import { 



  Utensils, 



  MapPin, 



  Phone, 



  Clock, 



  ExternalLink, 



  Calendar, 



  Sparkles, 



  Filter, 



  ArrowRight, 



  CheckCircle2, 



  AlertCircle, 



  X, 



  Search, 



  Share2, 



  ShoppingBag,



  Car,



  Bike,



  PlusCircle,



  Mail,



  Building2,



  ChevronRight



} from 'lucide-react';



import { GEORGINA_COMMUNITIES, OUT_OF_AREA, resolveCommunity, stripServiceTags, serviceTypesFor } from '../utils/communities';
import {
  formatDDMonthYYYY, generateSlug, isExpired, isListingExpired, formatCategoryLabel, getCategoryBadgeStyle } from '../services/discoveryService';







// Baseline dining spots (Option B: strict clean slate - empty until submitted & approved)



const BASELINE_RESTAURANTS = [];







const COMMUNITIES = ['All East Gwillimbury', ...GEORGINA_COMMUNITIES, OUT_OF_AREA];







// Helper for auto-capitalizing first letter of each word (Title Case)



function formatTitleCase(str) {



  if (!str) return '';



  return str.replace(/(?:^|\s|-|\/)([a-z\u00C0-\u017F])/g, match => match.toUpperCase());



}







// Helper for dynamic phone formatting as (909) 555-5555



function formatPhoneNumber(val) {



  if (!val) return '';



  const digits = val.replace(/\D/g, '').slice(0, 10);



  if (digits.length === 0) return '';



  if (digits.length <= 3) return `(${digits}`;



  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;



  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;



}







const DINING_DIR_CAT_RE = /(dining|restaurant|bakery|cafe|café|bistro|pub|grill|pizzeria|pizza|diner|eatery|brewery|winery|catering|deli|ice\s+cream|food)/i;
const DINING_NAME_RE = /\b(restaurant|bistro|pub|bar\s*&\s*grill|bar\s+and\s+grill|tap\s*&\s*kitchen|kitchen\s*\+\s*grill|pizzeria|pizza|diner|eatery|cafe|café|bakery|cakery|roastery|sushi|shawarma|bagel|schnitzel|catering|fine\s+foods|brewery|winery|ice\s+cream|gelato|deli|trattoria|wings|burger|burgers|taco|tacos|pho|thai|chinese\s+food)\b/i;
const REGULAR_MENU_RE = /^(regular menu(\s*(&|•)\s*(local\s*)?dining\s*info)?|menu\s*&\s*(local\s*)?dining\s*info|no current special(s)?|regular menu\s*•\s*no current special(s)?|dining\s*listing)$/i;

function isRegularMenuTitle(t) {
  const clean = (stripServiceTags(t) || t || '').trim();
  return !clean || REGULAR_MENU_RE.test(clean);
}

function normalizeRestaurantDisplayName(name) {
  return String(name || '').replace(/\bQv\b/g, 'QV').trim();
}

function normalizeRestaurantKey(name) {
  let s = String(name || '').toLowerCase().trim();
  s = s.replace(/^the\s+/, '');
  s = s.replace(/\([^)]*\)/g, ' ');
  s = s.replace(/\b(pub\s*&\s*restaurant|restaurant\s*&\s*bar|bar\s*&\s*grill|bar\s+and\s+grill|tap\s*&\s*kitchen|pancake\s*&\s*breakfast\s*house|pancake\s*house)\b/g, ' ');
  s = s.replace(/\s*(?:-\s*)?\b(holland landing|east gwillimbury|mount albert|queensville|sharon|keswick|sutton|jackson'?s point|pefferlaw|newmarket|georgina)\s*$/g, ' ');
  s = s.replace(/[^a-z0-9]+/g, '');
  return s || String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function inferDiningServiceTypes(evt, dirRow) {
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
  if (evt) {
    for (const s of serviceTypesFor(evt)) add(s);
  }
  if (out.length > 0) return out;

  const blob = `${evt?.business_name || dirRow?.name || ''} ${dirRow?.category || evt?.category || ''} ${evt?.title || ''} ${evt?.summary || dirRow?.notes || ''}`.toLowerCase();
  const takeoutOnly = /\b(take[\s-]?out\s+only|delivery\s+only|catering\s+only)\b/.test(blob);
  if (!takeoutOnly) add('Eat In');
  add('Take Out');
  if (/\b(deliver|pizza|pizzeria|wings|sushi|chinese|thai|shawarma|subs|sub\b|indian|burger|takeout|take-out)\b/.test(blob)) {
    add('Delivery');
  }
  return out;
}

export default function Dining() {



  const [searchParams, setSearchParams] = useSearchParams();



  const [selectedService, setSelectedService] = useState(searchParams.get('service') || 'All'); // 'All', 'Eat In', 'Take Out', 'Delivery'



  const [selectedCommunity, setSelectedCommunity] = useState(searchParams.get('community') || 'All East Gwillimbury');



  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');



  const [dbDining, setDbDining] = useState([]);



  const [loading, setLoading] = useState(true);







  // Submit Modal State



















  // Form fields (Strict: submissions only, full verification fields required)








































  // Sync state with URL params



  useEffect(() => {



    const params = new URLSearchParams();



    if (selectedService !== 'All') params.set('service', selectedService);



    if (selectedCommunity !== 'All East Gwillimbury') params.set('community', selectedCommunity);



    if (searchTerm.trim()) params.set('search', searchTerm.trim());



    setSearchParams(params, { replace: true });



  }, [selectedService, selectedCommunity, searchTerm, setSearchParams]);







  // Load approved dining listings from Supabase vendor_events



  useEffect(() => {



    let isMounted = true;



    async function loadDining() {
      try {
        setLoading(true);
        const fetchDir = async () => {
          const fullCols = 'id, slug, name, category, secondary_categories, community, location, phone, link, image_url, default_image_url, image_expires_at, notes, menu_items, status';
          const baseCols = 'id, slug, name, category, community, location, phone, link, image_url, notes, status';
          let res = await supabase.from('directory_listings').select(fullCols).eq('status', 'approved').order('name', { ascending: true }).limit(2000);
          if (res.error) {
            res = await supabase.from('directory_listings').select(baseCols).eq('status', 'approved').order('name', { ascending: true }).limit(2000);
          }
          return res;
        };

        const fetchVe = async () => {
          let res = await supabase.from('vendor_events').select(`${PUBLIC_LISTING_COLUMNS}, image_expires_at`).eq('status', 'approved').or(notEndedFilter());
          if (res.error && /image_expires_at/.test(res.error.message || '')) {
            res = await supabase.from('vendor_events').select(PUBLIC_LISTING_COLUMNS).eq('status', 'approved').or(notEndedFilter());
          }
          return res;
        };

        const [veRes, dirRes] = await Promise.all([
          fetchVe(),
          fetchDir()
        ]);

        if (!isMounted) return;

        const dirRows = Array.isArray(dirRes?.data) ? dirRes.data : [];
        const dirByKey = new Map();
        for (const d of dirRows) {
          const k = normalizeRestaurantKey(d.name);
          if (k && !dirByKey.has(k)) dirByKey.set(k, d);
        }

        const isDiningDirectoryRow = (d) => {
          const cat = String(d?.category || '').trim();
          const sec = Array.isArray(d?.secondary_categories) ? d.secondary_categories : [];
          if (DINING_DIR_CAT_RE.test(cat) || sec.some((s) => DINING_DIR_CAT_RE.test(String(s || '')))) {
            return true;
          }
          if ((!cat || /^local business$/i.test(cat)) && DINING_NAME_RE.test(String(d?.name || ''))) {
            return true;
          }
          return false;
        };

        const veRows = Array.isArray(veRes?.data) ? veRes.data : [];
        const diningEvents = veRows.filter(evt => {
          const cat = (evt.category || '').toLowerCase().trim();
          if (cat === 'library_events' || cat === 'municipal_news' || cat === 'theatre_events' || cat === 'chamber_events' || cat === 'news') {
            return false;
          }
          if (!(cat === 'dining' || cat === 'restaurant' || cat === 'food_and_drink' || cat === 'dining_deals')) {
            return false;
          }
          if (!isRegularMenuTitle(evt.title) && isListingExpired(evt)) {
            return false;
          }
          const matchedDir = dirByKey.get(normalizeRestaurantKey(evt.business_name));
          if (matchedDir && matchedDir.category && !isDiningDirectoryRow(matchedDir) && !/^local business$/i.test(matchedDir.category)) {
            return false;
          }
          return true;
        });

        const formattedVe = diningEvents.map(evt => {
          const matchedDir = dirByKey.get(normalizeRestaurantKey(evt.business_name)) || null;
          const sTypes = inferDiningServiceTypes(evt, matchedDir);
          const phoneMatch = evt.summary?.match(/(?:📞|Phone:?)\s*([0-9\-\(\)\s\.\+]{7,})/i);
          const rawPhone = evt.contact_phone || (phoneMatch ? phoneMatch[1].trim() : '') || matchedDir?.phone || '';
          const phone = formatPhoneNumber(rawPhone);
          const rawLoc = (evt.location && !/^east gwillimbury(,\s*on)?$/i.test(evt.location.trim()))
            ? evt.location
            : (matchedDir?.location || evt.location || 'East Gwillimbury, ON');
          const comm = resolveCommunity(
            (evt.community && !/^east gwillimbury$/i.test(evt.community.trim())) ? evt.community : (matchedDir?.community || evt.community),
            rawLoc
          );
          const cleanImg = resolveListingImage(evt, matchedDir, null, { allowPending: true });

          return {
            id: evt.id,
            slug: evt.slug || evt.id,
            directory_slug: matchedDir?.slug || null,
            business_name: normalizeRestaurantDisplayName(matchedDir?.name || evt.business_name || 'Local Restaurant'),
            search_aliases: [evt.business_name, matchedDir?.name].filter(Boolean),
            title: evt.title || 'Dining Feature',
            category: 'Dining',
            service_types: sTypes,
            community: comm,
            location: rawLoc,
            phone: phone,
            email: evt.submitter_email || '',
            event_start_date: evt.event_start_date,
            expires_after: evt.expires_after,
            event_date_label: evt.event_date_label || '',
            summary: evt.summary || matchedDir?.notes || '',
            image_url: cleanImg,
            contact_name: evt.contact_name || '',
            link: evt.link || matchedDir?.link || '',
            is_verified: true
          };
        });

        const formattedDir = dirRows.filter(isDiningDirectoryRow).map(d => {
          const sTypes = inferDiningServiceTypes(null, d);
          const phone = formatPhoneNumber(d.phone || '');
          const rawLoc = d.location || 'East Gwillimbury, ON';
          const comm = resolveCommunity(d.community, rawLoc);
          return {
            id: `dir-${d.id}`,
            slug: d.slug || d.id,
            directory_slug: d.slug || null,
            business_name: normalizeRestaurantDisplayName(d.name || 'Local Restaurant'),
            title: 'Regular Menu & Dining Info',
            category: 'Dining',
            service_types: sTypes,
            community: comm,
            location: rawLoc,
            phone: phone,
            email: '',
            event_start_date: null,
            expires_after: null,
            event_date_label: '',
            summary: d.notes || '',
            menu_items: d.menu_items || null,
            image_url: resolveBusinessImage(d, null),
            contact_name: '',
            link: d.link || '',
            is_verified: true
          };
        });

        setDbDining([...formattedVe, ...formattedDir]);
      } catch (err) {
        console.warn('Dining fetch error:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }



    loadDining();



    return () => { isMounted = false; };



  }, []);







  // Combined pool of restaurants: Supabase dynamic + baseline verified, grouping all active specials per restaurant
  const allRestaurants = useMemo(() => {
    const map = new Map();
    const addEntry = (r) => {
      const key = normalizeRestaurantKey(r.business_name);
      if (!key) return;
      const cleanTitle = (stripServiceTags(r.title) || r.title || '').trim();
      const isSpecial = !isRegularMenuTitle(cleanTitle);
      const offerObj = {
        id: r.id,
        slug: r.slug || r.id,
        title: cleanTitle || 'Dining Feature',
        isSpecial,
        event_date_label: r.event_date_label || '',
        event_start_date: r.event_start_date,
        expires_after: r.expires_after,
        summary: r.summary || '',
      };

      if (!map.has(key)) {
        map.set(key, {
          ...r,
          offers: [offerObj],
        });
      } else {
        const existing = map.get(key);
        const dup = existing.offers.some((o) => o.id === offerObj.id || o.title.toLowerCase() === offerObj.title.toLowerCase());
        if (!dup) {
          existing.offers.push(offerObj);
        }
        // Merge service types
        for (const st of (r.service_types || [])) {
          if (!existing.service_types.includes(st)) existing.service_types.push(st);
        }
        // Enrich missing contact/directory fields
        const aliasSet = new Set([...(existing.search_aliases || []), existing.business_name, ...(r.search_aliases || []), r.business_name].filter(Boolean));
        existing.search_aliases = Array.from(aliasSet);
        if (!existing.phone && r.phone) existing.phone = r.phone;
        if ((!existing.location || /^east gwillimbury(,\s*on)?$/i.test(existing.location)) && r.location) existing.location = r.location;
        if ((!existing.community || /^east gwillimbury$/i.test(existing.community)) && r.community) existing.community = r.community;
        if (!existing.image_url && r.image_url) existing.image_url = r.image_url;
        if (!existing.link && r.link) existing.link = r.link;
        if (!existing.summary && r.summary) existing.summary = r.summary;
        if (!existing.menu_items && r.menu_items) existing.menu_items = r.menu_items;
        if (!existing.directory_slug && r.directory_slug) existing.directory_slug = r.directory_slug;

        // If existing primary row was a generic "Regular Menu" placeholder and this row is a real Special Offer, promote the real Special Offer to primary
        if (isRegularMenuTitle(existing.title) && isSpecial) {
          const mergedOffers = existing.offers.filter((o) => o.isSpecial);
          map.set(key, {
            ...r,
            directory_slug: r.directory_slug || existing.directory_slug,
            service_types: existing.service_types,
            phone: r.phone || existing.phone,
            location: (r.location && !/^east gwillimbury(,\s*on)?$/i.test(r.location)) ? r.location : (existing.location || r.location),
            community: (r.community && !/^east gwillimbury$/i.test(r.community)) ? r.community : (existing.community || r.community),
            image_url: r.image_url || existing.image_url,
            link: r.link || existing.link,
            summary: r.summary || existing.summary,
            menu_items: r.menu_items || existing.menu_items || null,
            offers: mergedOffers.length ? mergedOffers : existing.offers,
          });
        } else if (existing.offers.some((o) => o.isSpecial)) {
          existing.offers = existing.offers.filter((o) => o.isSpecial);
        }
      }
    };

    for (const r of dbDining) addEntry(r);
    for (const r of BASELINE_RESTAURANTS) addEntry(r);

    // Sort restaurants with active Special Offers first, then alphabetically
    return Array.from(map.values()).sort((a, b) => {
      const aHasSpecial = (a.offers || []).some((o) => o.isSpecial);
      const bHasSpecial = (b.offers || []).some((o) => o.isSpecial);
      if (aHasSpecial !== bHasSpecial) return aHasSpecial ? -1 : 1;
      return (a.business_name || '').localeCompare(b.business_name || '');
    });
  }, [dbDining]);







  // Filtered list



  const filteredRestaurants = useMemo(() => {
    const base = allRestaurants.filter(r => {
      // Expiration check: if stop date has passed, hide
      if (r.expires_after && isExpired(r.expires_after)) return false;

      // Service filter: Eat In, Take Out, Delivery
      if (selectedService !== 'All' && !r.service_types.includes(selectedService)) {
        return false;
      }

      // Community filter
      if (selectedCommunity !== 'All East Gwillimbury' && r.community !== selectedCommunity) {
        return false;
      }

      return true;
    });

    if (!searchTerm.trim()) return base;

    return filterByQuery(base, searchTerm, (r) => {
      const offersText = (r.offers || []).map((o) => `${o.title} ${o.summary} ${o.event_date_label}`).join(' ');
      const aliasesText = (r.search_aliases || []).join(' ');
      const menuText = extractMenuSearchText(r.menu_items);
      return {
        primary: `${r.business_name || ''} ${aliasesText} ${r.title || ''}`,
        secondary: `${r.community || ''} ${(r.service_types || []).join(' ')} ${r.category || ''}`,
        body: `${r.summary || ''} ${r.location || ''} ${menuText} ${offersText}`,
      };
    });
  }, [allRestaurants, selectedService, selectedCommunity, searchTerm]);














  // Schema.org Structured Data for Local Dining & Restaurants



  const jsonLdData = useMemo(() => {



    return {



      "@context": "https://schema.org",



      "@type": "ItemList",



      "name": "Local Dining & Restaurants in East Gwillimbury, Ontario",



      "description": "Directory of verified local restaurants, bistros, pubs, diners, and take-out spots across Holland Landing, Mount Albert, Queensville, and Sharon.",



      "itemListElement": filteredRestaurants.slice(0, 40).map((r, idx) => ({



        "@type": "ListItem",



        "position": idx + 1,



        "item": {



          "@type": "Restaurant",



          "name": r.business_name,



          "description": r.summary || r.title,



          "telephone": r.phone || undefined,



          "address": {



            "@type": "PostalAddress",



            "streetAddress": r.location || "East Gwillimbury",



            "addressLocality": r.community || "East Gwillimbury",



            "addressRegion": "ON",



            "addressCountry": "CA"



          },



          "servesCuisine": r.title || "Local Dining",



          "url": r.link || "https://welcomeeg.ca/dining"



        }



      }))



    };



  }, [filteredRestaurants]);







  return (



    <div className="max-w-[1440px] mx-auto w-full px-4 md:px-8 lg:px-12 py-10 flex flex-col gap-8">



      {/* Schema.org Structured Data for Search Engines & Google Search Console */}



      <script



        type="application/ld+json"



        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdData).replace(/</g, '\\u003c') }}



      />



      {/* Page Header */}



      {/* Page Header — Design B East Gwillimbury Atmospheric Sunset */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-lake-950 via-lake-800 to-indigo-950 text-white p-8 sm:p-10 md:p-14 shadow-lift border border-lake-700/50">
        <div className="absolute right-0 top-0 w-96 h-96 bg-sun-400/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 -bottom-10 w-80 h-80 bg-coral-500/10 rounded-full blur-3xl pointer-events-none" />

        <svg
          className="absolute -right-12 -bottom-16 w-[500px] h-[220px] text-white/[0.03] pointer-events-none select-none"
          viewBox="0 0 1440 320"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M0,192L48,197.3C96,203,192,213,288,192C384,171,480,117,576,122.7C672,128,768,192,864,208C960,224,1056,192,1152,165.3C1248,139,1344,117,1392,106.7L1440,96L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z" />
        </svg>

        <div className="relative z-10 max-w-4xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-lake-900/80 border border-lake-600/70 text-sun-200 text-xs sm:text-sm font-bold mb-4 shadow-sm backdrop-blur-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-sun-400 animate-pulse" aria-hidden="true"></span>
            {loading
              ? <ThinkingInline active />
              : <span>({allRestaurants.length}) Verified Dining Spots &bull; Eat In &bull; Take Out &bull; Delivery</span>}
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black tracking-tight font-display text-white leading-[1.1] mb-4">
            Local Dining in East Gwillimbury
          </h1>

          <p className="text-blue-100 text-sm sm:text-base md:text-lg leading-relaxed max-w-2xl font-medium">
            Discover verified restaurants, diners, pubs, bistros, and cafes across Holland Landing, Mount Albert, Sharon, and Queensville.
          </p>
          <p className="text-sun-200/95 text-xs sm:text-sm md:text-base leading-relaxed max-w-2xl font-semibold mt-2">
            By default, restaurants and cafés with active dining specials appear first at the top, followed alphabetically by all verified local dining establishments.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3 sm:gap-4">
            <a
              href="/submission?tab=dining"
              className="inline-flex items-center gap-2 min-h-[46px] px-6 rounded-full bg-coral-600 hover:bg-sun-400 text-white hover:text-lake-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-pop-sm hover:-translate-y-0.5 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Submit Restaurant Listing</span>
              <span>&rarr;</span>
            </a>
          </div>
        </div>
      </div>

      {/* Filter Bar — Design B Pill Styling */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-lake-100 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Category / Service Selector: Eat In, Take Out, Delivery */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lake-900 font-black uppercase text-xs tracking-wider mr-1">Service:</span>
            {['All', 'Eat In', 'Take Out', 'Delivery'].map(service => (
              <button
                key={service}
                type="button"
                onClick={() => setSelectedService(service)}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                  selectedService === service
                    ? 'bg-lake-800 text-white shadow-pop-sm'
                    : 'bg-lake-50/70 text-lake-900 hover:bg-lake-100 border border-lake-100/50'
                }`}
              >
                {service === 'Eat In' && <Utensils className="w-3.5 h-3.5 text-amber-400" />}
                {service === 'Take Out' && <Car className="w-3.5 h-3.5 text-emerald-400" />}
                {service === 'Delivery' && <Bike className="w-3.5 h-3.5 text-cyan-400" />}
                <span>{service === 'All' ? 'All Services' : service === 'Eat In' ? 'Dine-In' : service}</span>
              </button>
            ))}
          </div>

          {/* Community Selector */}
          <div className="flex items-center gap-3">
            <select
              aria-label="Filter by community"
              value={selectedCommunity}
              onChange={e => setSelectedCommunity(e.target.value)}
              className="w-full md:w-auto min-h-[44px] px-3.5 py-2 rounded-xl border border-gray-200 text-base font-bold text-gray-800 bg-gray-50 focus:outline-none focus:border-lake-800"
            >
              {COMMUNITIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Full-Width Search Row */}
        <div className="relative w-full">
          <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search restaurants, cuisine, or dish"
            placeholder="Search restaurant, cuisine, or dish..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full min-h-[46px] pl-11 pr-10 py-2.5 rounded-xl border border-gray-200 text-base font-semibold text-gray-900 bg-gray-50 focus:outline-none focus:border-lake-800 focus:bg-white"
          />
          {searchTerm && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-200/70 text-sm font-black"
            >
              ✕
            </button>
          )}
        </div>
      </div>







      {/* Restaurant Cards Grid */}



      <div className="space-y-4">



        <div className="flex items-center justify-between">



          <h2 className="text-xl font-black text-gray-900 tracking-tight flex flex-wrap items-center gap-2">
            <span>Verified Restaurants &amp; Dining {loading ? '' : `(${filteredRestaurants.length})`}</span>
            {loading && <ThinkingInline active className="text-sm text-[#00008b]" />}
          </h2>



          <span className="text-xs text-gray-500 font-semibold">



            Submissions verified by phone &bull; East Gwillimbury



          </span>



        </div>







        {loading ? (
          <ThinkingCard active subtitle="Gathering verified local restaurants, menus, and daily specials..." />
        ) : filteredRestaurants.length === 0 ? (



          <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 space-y-4">



            <div className="w-16 h-16 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto text-lake-800">



              <Utensils className="w-8 h-8" />



            </div>



            <div className="space-y-1">



              <h3 className="text-xl font-black text-gray-900">



                {allRestaurants.length === 0 ? "No active dining listings yet" : "No restaurants match your current filter"}



              </h3>



              <p className="text-xs text-gray-600 max-w-md mx-auto leading-relaxed">



                {allRestaurants.length === 0



                  ? "We are currently accepting verified restaurant and dining submissions across East Gwillimbury. Are you a local owner? Post your dine-in hours, takeout specials, or delivery menus directly."



                  : "Try clearing your search term, changing communities, or resetting your service filters to view more local dining options."}



              </p>



            </div>

            <ZeroResultRescue
              query={searchTerm}
              page="dining"
              candidates={allRestaurants.flatMap((r) => [r.business_name, ...(r.search_aliases || [])]).filter(Boolean)}
              onSelectSuggestion={(s) => setSearchTerm(s)}
              hasActiveFilters={selectedService !== 'All' || selectedCommunity !== 'All East Gwillimbury'}
            />

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">



              <a
                href="/submission?tab=dining"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-lake-800 text-white rounded-xl text-xs font-black uppercase tracking-wider hover:bg-lake-700 transition-all shadow-sm"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Submit Restaurant Listing</span>
              </a>



              {allRestaurants.length > 0 && (



                <button



                  type="button"



                  onClick={() => { setSelectedService('All'); setSelectedCommunity('All East Gwillimbury'); setSearchTerm(''); }}



                  className="px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-gray-200 transition-all"



                >



                  Reset Filters



                </button>



              )}



            </div>



          </div>



        ) : (



          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">



            {filteredRestaurants.map(restaurant => {



              const addressQuery = restaurant.location ? encodeURIComponent(restaurant.location) : '';



              const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${addressQuery}`;







              return (



                <div



                  key={restaurant.id}



                  className={CARD_SHELL_CLASS}



                >



                  <div className={`h-2 ${getCardStripeClass('dining', 'coral')}`} aria-hidden="true" />
                  <div className="p-6 flex-1 flex flex-col justify-between min-w-0">
                  <div>



                    {/* Top Badges */}



                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">



                      <div className="flex flex-wrap items-center gap-1.5">



                        <span className={`py-0.5 px-2.5 inline-flex items-center justify-center text-center leading-none text-[10.5px] font-medium uppercase whitespace-nowrap rounded ${getCategoryBadgeStyle('dining', 'dining')}`}>



                          Local Dining



                        </span>



                        <span className="text-[11px] font-medium text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">



                          {restaurant.community}



                        </span>



                      </div>







                      {/* Service Category Badges */}



                      <div className="flex flex-wrap items-center gap-1">



                        {restaurant.service_types.map(st => (



                          <span



                            key={st}



                            className={`text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded ${



                              st === 'Eat In'



                                ? 'bg-amber-400 text-slate-950 border border-amber-500'



                                : st === 'Take Out'



                                ? 'bg-emerald-700 text-white border border-emerald-800'



                                : 'bg-blue-700 text-white border border-blue-800'



                            }`}



                          >



                            {st === 'Eat In' ? 'Dine-In' : st}



                          </span>



                        ))}



                      </div>



                    </div>







                    {/* RESTAURANT NAME & OFFER HEADLINE */}
                    <div className="mt-1">
                      <div className="text-[11px] uppercase tracking-wider font-extrabold text-lake-800 mb-0.5">
                        Restaurant / Establishment
                      </div>
                      <h3 className="text-[22px] font-bold font-[700] text-slate-950 leading-snug group-hover:text-lake-800 transition-colors" style={{ fontWeight: 700 }}>
                        {restaurant.business_name}
                      </h3>
                      {(() => {
                        const specialOffers = (restaurant.offers || []).filter((o) => o.isSpecial);
                        const cleanTitle = (stripServiceTags(restaurant.title) || restaurant.title || '').trim();
                        const hasSpecial = specialOffers.length > 0 || Boolean(cleanTitle && !/^(regular menu(\s*(&|•)\s*(local\s*)?dining\s*info)?|menu\s*&\s*(local\s*)?dining\s*info|no current special(s)?|dining\s*listing)$/i.test(cleanTitle));
                        if (!hasSpecial) {
                          return (
                            <div className="mt-1.5 space-y-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">Regular Menu &bull; No Current Specials</span>
                              <p className="text-xs text-slate-600 bg-amber-50/70 border border-amber-200/80 rounded-xl p-2.5 leading-relaxed">
                                Know a deal here? Take a picture of a menu, specials board, or Facebook &amp; Instagram post and{' '}
                                <a href="/submission?tab=dining" className="font-extrabold text-[#00008b] hover:underline">submit a free special &rarr;</a>
                              </p>
                            </div>
                          );
                        }
                        if (specialOffers.length <= 1) {
                          return (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 mt-1.5">&#9733; Special Offer</span>
                              <p className="text-[16px] font-semibold text-amber-900 mt-1">{specialOffers[0]?.title || cleanTitle}</p>
                            </>
                          );
                        }
                        return (
                          <div className="mt-1.5 space-y-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                              &#9733; {specialOffers.length} Active Special Offers
                            </span>
                            <ul className="space-y-1">
                              {specialOffers.map((off) => (
                                <li key={off.id} className="text-[15px] font-semibold text-amber-900 leading-snug">
                                  <Link to={`/dining/${off.slug || off.id}`} className="hover:text-lake-800 hover:underline inline-flex items-start gap-1.5">
                                    <span className="text-amber-600 shrink-0">&bull;</span>
                                    <span>{off.title}</span>
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })()}
                    </div>

                    {/* PHYSICAL ADDRESS, PHONE & SCHEDULE INFO */}
                    <div className="space-y-2.5 mt-4 text-[15px] font-normal text-slate-800">
                      
                      {/* Physical Address */}
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-slate-900">Address: </span>
                          <a
                            href={gmapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-green-900 hover:underline text-green-800 font-normal inline-flex items-center gap-1 leading-snug"
                            title="Open physical address in Google Maps"
                          >
                            <span>{restaurant.location}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-green-800 shrink-0 inline" />
                          </a>
                        </div>
                      </div>

                      {/* Phone Number */}
                      {restaurant.phone ? (
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-900">Phone: </span>
                            <a
                              href={`tel:${restaurant.phone.replace(/[^0-9]/g, '')}`}
                              className="font-bold text-emerald-800 hover:underline"
                              title="Call restaurant"
                            >
                              {restaurant.phone}
                            </a>
                          </div>
                        </div>
                      ) : null}

                      {/* Dates & Schedule */}
                      {restaurant.event_date_label ? (
                        <div className="flex items-start gap-2 text-slate-700">
                          <Clock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-slate-900">Dates: </span>
                            <span>
                              {restaurant.event_start_date && restaurant.expires_after && restaurant.event_start_date !== restaurant.expires_after
                                ? `Multi-Day Special: ${restaurant.event_date_label}`
                                : (restaurant.event_start_date ? `Special Date: ${restaurant.event_date_label}` : restaurant.event_date_label)}
                            </span>
                          </div>
                        </div>
                      ) : restaurant.expires_after ? (
                        <div className="flex items-start gap-2 text-slate-700">
                          <Clock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-slate-900">Dates: </span>
                            <span>
                              {restaurant.event_start_date && restaurant.expires_after !== restaurant.event_start_date
                                ? `Multi-Day Special: ${restaurant.event_start_date} – ${restaurant.expires_after}`
                                : `Special Date: ${restaurant.expires_after}`}
                            </span>
                          </div>
                        </div>
                      ) : null}

                    </div>

                    {/* Description Snippet */}
                    {restaurant.summary && (
                      <div className="mt-3.5 pt-3 border-t border-slate-100">
                        <span className="text-[11px] uppercase tracking-wider font-extrabold text-slate-500 block mb-1">
                          Description
                        </span>
                        <p className="text-[15px] text-slate-700 font-normal line-clamp-3 leading-relaxed">
                          {restaurant.summary}
                        </p>
                      </div>
                    )}

                  </div>

                  {/* Bottom Action Links: Directions & Description Button (own row right-aligned so "Description" never wraps) */}
                  <div className="mt-6 px-6 py-3.5 -mx-6 -mb-6 bg-coral-50/50 border-t border-lake-100 flex flex-col gap-2">
                    <a
                      href={gmapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-green-800 hover:text-green-900 flex items-center gap-1 py-1 px-1"
                    >
                      <MapPin className="w-3.5 h-3.5 text-green-800 shrink-0" />
                      <span>Directions &amp; Reviews</span>
                    </a>

                    <div className="flex justify-end">
                      <Link
                        to={`/dining/${restaurant.slug || restaurant.id}`}
                        className="px-4 py-2 rounded-full bg-lake-800 hover:bg-coral-600 text-white text-[13px] font-black uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
                      >
                        <span>Description</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </Link>
                    </div>
                  </div>
                  </div>
                </div>
              );
            })}



          </div>



        )}



      </div>







      {/* Restaurant submission moved to dedicated full page: /submit/dining */}

    </div>



  );



}



