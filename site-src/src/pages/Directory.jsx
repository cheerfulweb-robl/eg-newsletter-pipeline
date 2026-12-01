import React, { useState, useEffect, useMemo, useRef } from 'react';
import { filterByQuery, extractMenuSearchText } from '../utils/fuzzySearch.js';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { trackedLink, businessPath, notEndedFilter, hasMerchantLink } from '../utils/links';
import { GEORGINA_COMMUNITIES as TOWNS } from '../utils/communities';
import { CARD_SHELL_CLASS, getCardStripeClass } from '../utils/cardStyles';
import ClaimBusinessModal from '../components/ClaimBusinessModal';
import { ThinkingInline, ThinkingCard } from '../components/ThinkingStatus';
import ZeroResultRescue from '../components/ZeroResultRescue';
import { 
  Building2, 
  MapPin, 
  Search, 
  ExternalLink, 
  ArrowLeft, 
  ChevronRight, 
  ChevronLeft,
  Sparkles, 
  Filter,
  Compass,
  Tag,
  Store,
  Calendar,
  Building,
  ShieldCheck
} from 'lucide-react';
import { 
  formatTitleCase, 
  formatCategoryLabel, 
  generateSlug,
  getAlphabeticalSortName,
  getAlphabeticalFirstLetter,
  isListingExpired
} from '../services/discoveryService';

const PAGE_SIZE = 50;
const ALPHABET = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

const GEORGINA_COMMUNITIES = ['All', ...TOWNS];

const CURATED_GEORGINA_DIRECTORY = [];

export default function Directory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [dbListings, setDbListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [approvedEvents, setApprovedEvents] = useState([]);

  // Search & Filter state derived from searchParams or component state
  const currentLetter = (searchParams.get('letter') || 'ALL').toUpperCase();
  const currentPage = parseInt(searchParams.get('page') || '1', 10);
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');
  const [selectedCommunity, setSelectedCommunity] = useState(() => searchParams.get('community') || 'All');
  const [hiddenGemsOnly, setHiddenGemsOnly] = useState(false);
  const [claimedIds, setClaimedIds] = useState(new Set());
  const [claimTarget, setClaimTarget] = useState(null);
  const [claimNotice, setClaimNotice] = useState(null);
  const claimTokenHandledRef = useRef('');

  useEffect(() => {
    const token = searchParams.get('claim_token');
    if (!token || claimTokenHandledRef.current === token) return;
    claimTokenHandledRef.current = token;

    const next = new URLSearchParams(searchParams);
    next.delete('claim_token');
    setSearchParams(next, { replace: true });

    if (!/^[0-9a-f-]{16,128}$/i.test(token.trim())) {
      setClaimNotice({ tone: 'bad', text: 'Could not confirm that claim link.' });
      return;
    }

    (async () => {
      try {
        const { data } = await supabase.rpc('wg_confirm_business_claim', { token_input: token.trim() });
        if (data && data.success) {
          setClaimNotice({ tone: 'ok', text: `Email confirmed! Your claim for "${data.business_name}" has been sent to our admin team for verification.` });
        } else {
          setClaimNotice({ tone: 'bad', text: (data && data.error) || 'Could not confirm that claim link.' });
        }
      } catch (_) {
        setClaimNotice({ tone: 'bad', text: 'Could not confirm that claim link.' });
      }
    })();
  }, [searchParams, setSearchParams]);

  // Load active businesses / venues from Supabase directory_listings
  useEffect(() => {
    let isMounted = true;
    async function loadDirectoryData() {
      let timeoutId;
      try {
        setLoading(true);
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Directory request timed out')), 10000);
        });
        const [listingsRes, eventsRes, claimedRes] = await Promise.race([
          Promise.all([
            supabase
              .from('directory_listings')
              .select('id, name, category, community, location, link, phone, slug, status, notes, menu_items')
              .eq('status', 'approved')
              .order('name', { ascending: true })
              .then(async (res) => {
                if (res.error && /menu_items/i.test(res.error.message || '')) {
                  return supabase
                    .from('directory_listings')
                    .select('id, name, category, community, location, link, phone, slug, status, notes')
                    .eq('status', 'approved')
                    .order('name', { ascending: true });
                }
                return res;
              }),
            supabase
              .from('vendor_events')
              .select('id, slug, business_name, title, location, category, event_start_date, expires_after, event_date_label, date_type, recurrence_rule')
              .eq('status', 'approved').or(notEndedFilter()),
            Promise.resolve(supabase.rpc('wg_claimed_business_ids')).catch(() => ({ data: [] })),
          ]),
          timeoutPromise,
        ]);
        clearTimeout(timeoutId);

        const listingsData = listingsRes?.data;
        const eventsList = eventsRes?.data;

        if (eventsList && eventsList.length > 0 && isMounted) {
          setApprovedEvents(eventsList.filter(evt => !isListingExpired(evt)));
        }

        if (isMounted && Array.isArray(claimedRes?.data)) {
          setClaimedIds(new Set(claimedRes.data));
        }

        if (listingsData && listingsData.length > 0 && isMounted) {
          setDbListings(listingsData);
          return;
        }

        // 2. Fallback: vendor_events if directory_listings is not populated
        const { data: eventsData } = await supabase
          .from('vendor_events')
          .select('business_name, location, category, community, link')
          .eq('status', 'approved').or(notEndedFilter());

        if (eventsData && isMounted) {
          const mapped = eventsData
            .filter(it => it.business_name && it.business_name.trim().length > 2)
            .map(it => ({
              name: it.business_name.trim(),
              location: it.location || 'East Gwillimbury, ON',
              community: it.community || 'East Gwillimbury',
              category: formatCategoryLabel(it.category || 'Local Business'),
              link: it.link || ''
            }));
          setDbListings(mapped);
        }
      } catch (err) {
        console.warn('Notice: Loading directory listings:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadDirectoryData();
    return () => { isMounted = false; };
  }, []);

  // Merge and deduplicate directory listings with curated fallback
  const allListings = useMemo(() => {
    const rawListings = (dbListings && dbListings.length > 0)
      ? dbListings.map(item => ({
          ...item,
          name: item.name || item.business_name,
          category: formatCategoryLabel(item.category || 'Local Business'),
          community: item.community || 'East Gwillimbury',
          location: item.location || 'East Gwillimbury, ON',
          link: item.link || '',
          phone: item.phone || ''
        }))
      : CURATED_GEORGINA_DIRECTORY;

    return [...rawListings].sort((a, b) => {
      const nameA = getAlphabeticalSortName(a.name);
      const nameB = getAlphabeticalSortName(b.name);
      return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
    });
  }, [dbListings]);

  // Map of matched approved published events for each business listing
  const businessEventsMap = useMemo(() => {
    const map = {};
    if (!approvedEvents || approvedEvents.length === 0) return map;

    const cleanStr = (s) => {
      if (!s) return '';
      return s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, ' ');
    };

    const cleanedEvents = approvedEvents
      .filter(evt => !/^\s*(regular\s+menu|general\s+business\s+profile|business\s+listing)/i.test(evt?.title || ''))
      .map(evt => ({
        evt,
        bName: cleanStr(evt.business_name),
        eLoc: cleanStr(evt.location),
        eTitle: cleanStr(evt.title),
      }));

    allListings.forEach(item => {
      const lName = cleanStr(item.name);
      if (!lName) return;
      const matched = [];

      for (let i = 0; i < cleanedEvents.length; i++) {
        const { evt, bName, eLoc, eTitle } = cleanedEvents[i];
        if (bName && (bName.includes(lName) || lName.includes(bName))) {
          matched.push(evt);
        } else if (eLoc.includes(lName) || eTitle.includes(lName)) {
          matched.push(evt);
        }
      }

      map[item.name] = matched;
    });

    return map;
  }, [allListings, approvedEvents]);

  // Incremental published event counter for each business listing
  const eventCounts = useMemo(() => {
    const counts = {};
    Object.keys(businessEventsMap).forEach(name => {
      counts[name] = businessEventsMap[name].length;
    });
    return counts;
  }, [businessEventsMap]);


  // Letter counts for Alphabetical Nav Bar (ignoring leading "The")
  const letterCounts = useMemo(() => {
    const counts = { ALL: allListings.length };
    ALPHABET.forEach(letter => {
      if (letter !== 'ALL') counts[letter] = 0;
    });
    allListings.forEach(item => {
      const firstChar = getAlphabeticalFirstLetter(item.name);
      if (counts[firstChar] !== undefined) {
        counts[firstChar]++;
      }
    });
    return counts;
  }, [allListings]);

  // Filter listings based on letter, search term, and community
  const filteredListings = useMemo(() => {
    const base = allListings.filter(item => {
      // Letter filter (ignoring leading "The"). A typed search looks through every letter.
      if (currentLetter !== 'ALL' && !searchTerm.trim()) {
        const firstChar = getAlphabeticalFirstLetter(item.name);
        if (firstChar !== currentLetter) return false;
      }

      // Community filter
      if (selectedCommunity !== 'All') {
        const c1 = (item.community || '').toLowerCase();
        const c2 = selectedCommunity.toLowerCase();
        if (!c1.includes(c2) && !(item.location || '').toLowerCase().includes(c2)) return false;
      }

      // Hidden Gems filter: businesses without a website or without active published events
      if (hiddenGemsOnly) {
        const hasExt = hasMerchantLink(item.link);
        const hasEvts = (businessEventsMap[item.name] || []).length > 0;
        if (hasExt && hasEvts) return false;
      }

      return true;
    });

    if (!searchTerm.trim()) return base;

    return filterByQuery(base, searchTerm, (item) => ({
      primary: item.name || '',
      secondary: `${item.category || ''} ${item.community || ''}`,
      body: `${item.location || ''} ${item.notes || ''} ${extractMenuSearchText(item.menu_items)}`,
    }));
  }, [allListings, currentLetter, selectedCommunity, searchTerm, hiddenGemsOnly, businessEventsMap]);

  // Pagination (50 items per page)
  const totalPages = Math.max(1, Math.ceil(filteredListings.length / PAGE_SIZE));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedListings = useMemo(() => {
    const startIndex = (validPage - 1) * PAGE_SIZE;
    return filteredListings.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredListings, validPage]);

  // Handle URL updates for Letter and Page changes
  const updateNavigation = (letter, page = 1) => {
    const params = new URLSearchParams(searchParams);
    if (letter && letter !== 'ALL') {
      params.set('letter', letter);
    } else {
      params.delete('letter');
    }

    if (page > 1) {
      params.set('page', String(page));
    } else {
      params.delete('page');
    }

    setSearchParams(params);
  };

  const setPage = (newPage) => {
    updateNavigation(currentLetter, newPage);
  };

  const setLetter = (newLetter) => {
    updateNavigation(newLetter, 1);
  };

  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 md:px-8 lg:px-12 py-8">
      {/* 1. Breadcrumbs Linking Alphabetical Directory Pages */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-500 mb-6">
        <Link to="/" className="hover:text-lake-800 flex items-center gap-1 transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
        <span>/</span>
        <button
          type="button"
          onClick={() => setLetter('ALL')}
          className={`hover:text-lake-800 transition-colors ${currentLetter === 'ALL' && validPage === 1 ? 'text-gray-900 font-bold' : ''}`}
        >
          A — Z Business Directory
        </button>

        {currentLetter !== 'ALL' && (
          <>
            <span>/</span>
            <span className="text-lake-800 font-bold">
              Letter {currentLetter} {loading ? '' : `(${filteredListings.length} ${filteredListings.length === 1 ? 'listing' : 'listings'})`}
            </span>
          </>
        )}

        {totalPages > 1 && (
          <>
            <span>/</span>
            <span className="text-gray-900 font-bold">
              Page {validPage} of {totalPages}
            </span>
          </>
        )}
      </nav>

      {/* 2. Hero Header — Design B East Gwillimbury Atmospheric Sunset */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-lake-950 via-lake-800 to-indigo-950 text-white p-8 sm:p-10 md:p-14 shadow-lift border border-lake-700/50 mb-8">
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
              : <span>({allListings.length}+) Verified Businesses &bull; East Gwillimbury Location Registry</span>}
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black tracking-tight font-display text-white leading-[1.1] mb-4">
            A — Z Business &amp; Location Directory
          </h1>

          <p className="text-blue-100 text-sm sm:text-base md:text-lg font-medium leading-relaxed max-w-2xl">
            Explore verified local businesses, recreation centres, municipal landmarks, community halls, event venues, and services across Holland Landing, Mount Albert, Sharon, Queensville, and all of East Gwillimbury.
          </p>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-8 text-xs font-bold text-blue-200">
            <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-bold text-blue-100">
              <Store className="w-4 h-4 text-sun-300" />
              {loading ? <ThinkingInline active /> : <span>{allListings.length}+ Verified Establishments</span>}
            </span>
            <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-bold text-blue-100">
              <Compass className="w-4 h-4 text-emerald-300" />
              <span>50 Listings Per Directory Page</span>
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/claim-benefits#submit-business-form"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl bg-sun-400 hover:bg-sun-300 text-lake-950 font-black text-base shadow-lg transition-all"
            >
              <Store className="w-5 h-5" aria-hidden="true" />
              <span>Submit Your Business and Add Your Specials</span>
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* 3. Alphabetical Breadcrumb / Jump Bar (A — Z) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-gray-500">
            Alphabetical Index (A — Z):
          </span>
          {currentLetter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setLetter('ALL')}
              className="text-xs font-bold text-lake-800 hover:underline"
            >
              Reset to Full Directory (All)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ALPHABET.map(letter => {
            const count = letterCounts[letter] || 0;
            const isSelected = currentLetter === letter;
            const hasItems = count > 0;

            return (
              <button
                key={letter}
                type="button"
                disabled={!hasItems && letter !== 'ALL'}
                onClick={() => setLetter(letter)}
                title={`${letter === 'ALL' ? 'All Letters' : `Letter ${letter}`}: ${count} listings`}
                className={`min-w-9 h-9 px-2 rounded-xl text-xs font-black uppercase transition-all flex items-center justify-center gap-1 ${
                  isSelected
                    ? 'bg-lake-800 text-white shadow-sm'
                    : hasItems
                      ? 'bg-gray-100 text-gray-800 hover:bg-gray-200 hover:text-blue-950'
                      : 'bg-gray-50 text-gray-300 cursor-not-allowed'
                }`}
              >
                <span>{letter}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Search & Community Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6 shadow-sm mb-8 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Keyword Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                if (validPage !== 1) setPage(1);
              }}
              placeholder="Search by business name, venue, street address, or category..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-lake-800"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setHiddenGemsOnly(v => !v);
              if (validPage !== 1) setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-colors shrink-0 ${
              hiddenGemsOnly
                ? 'bg-amber-400 text-amber-950 border-amber-500 shadow-xs'
                : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
            }`}
            title="Show local businesses without a website or without current published events"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Hidden Gems</span>
          </button>

          {/* Reset Filters */}
          {(searchTerm || selectedCommunity !== 'All' || currentLetter !== 'ALL' || hiddenGemsOnly) && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCommunity('All');
                setHiddenGemsOnly(false);
                setLetter('ALL');
              }}
              className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors whitespace-nowrap"
            >
              Clear Filters
            </button>
          )}
        </div>

        {/* Community Pills */}
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 block mb-2">
            Filter by Community:
          </span>
          <div className="flex flex-wrap gap-2">
            {GEORGINA_COMMUNITIES.map(comm => (
              <button
                key={comm}
                type="button"
                onClick={() => {
                  setSelectedCommunity(comm);
                  if (validPage !== 1) setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedCommunity === comm
                    ? 'bg-lake-800 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                }`}
              >
                {comm}
              </button>
            ))}
          </div>
        </div>
      </div>

      {claimNotice && (
        <div className={`mb-6 p-4 rounded-2xl border text-sm font-bold ${claimNotice.tone === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'}`}>
          {claimNotice.text}
        </div>
      )}

      {/* 5. Directory Stats Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 px-1 text-xs text-gray-600 font-semibold">
        <div>
          {loading ? (
            <ThinkingInline active className="text-sm text-[#00008b]" />
          ) : (
            <>
              Showing <strong className="text-gray-900">{filteredListings.length === 0 ? 0 : (validPage - 1) * PAGE_SIZE + 1}</strong> – <strong className="text-gray-900">{Math.min(validPage * PAGE_SIZE, filteredListings.length)}</strong> of <strong className="text-gray-900">{filteredListings.length}</strong> establishments
              {currentLetter !== 'ALL' && <span> under letter <strong className="text-lake-800 font-bold">"{currentLetter}"</strong></span>}
            </>
          )}
        </div>

        {!loading && totalPages > 1 && (
          <div className="flex items-center gap-1 font-bold text-gray-700">
            <span>Page {validPage} of {totalPages}</span>
          </div>
        )}
      </div>

      {/* 6. Directory Cards Grid (50 per page) */}
      {loading ? (
        <div className="mb-10">
          <ThinkingCard active subtitle="Pulling up verified local businesses, services, and community venues..." />
        </div>
      ) : paginatedListings.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
          {paginatedListings.map((item, idx) => {
            const hasExternal = hasMerchantLink(item.link);
            const mapQuery = `${item.name}, ${item.location || ''}${item.location && item.location.toLowerCase().includes('georgina') ? '' : ', East Gwillimbury, ON'}`.trim();
            const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;

            return (
              <div
                key={`${item.name}-${idx}`}
                className={CARD_SHELL_CLASS}
              >
                <div className={`h-2 ${getCardStripeClass(item.category, 'lake')}`} aria-hidden="true" />
                <div className="p-5 flex-1 flex flex-col justify-between min-w-0">
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h2 className="font-display text-lg font-extrabold text-lake-950 leading-snug">
                      {item.slug ? (
                        <Link to={businessPath(item)} className="hover:text-lake-800 hover:underline">{item.name}</Link>
                      ) : item.name}
                    </h2>
                    <span className="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-lake-100 text-lake-900 border border-lake-200">
                      {item.community}
                    </span>
                  </div>

                  <a
                    href={gmapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs text-emerald-800 font-semibold mb-3 hover:text-emerald-900 hover:underline group/loc"
                    title={`Open ${item.name} location in Google Maps`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-coral-600 shrink-0 group-hover/loc:scale-110 transition-transform" />
                    <span className="truncate">{item.location}</span>
                  </a>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-lake-50 text-lake-900 border border-lake-100 text-[11px] font-bold">
                      <Tag className="w-3 h-3 text-coral-600" />
                      <span>{item.category}</span>
                    </div>

                    {((businessEventsMap[item.name] || []).length > 0) ? (
                      <Link
                        to={item.slug ? businessPath(item) : `/businesses/${generateSlug(item.name)}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors bg-blue-50 text-lake-800 border-blue-200 hover:bg-lake-800 hover:text-white group/evt"
                        title={(businessEventsMap[item.name].length === 1)
                          ? `View active special, sale, or event for ${item.name}`
                          : `View ${businessEventsMap[item.name].length} active specials, sales & events for ${item.name}`
                        }
                      >
                        <Calendar className="w-3 h-3 text-lake-800 group-hover/evt:text-white transition-colors" />
                        <span>{businessEventsMap[item.name].length} {businessEventsMap[item.name].length === 1 ? 'Active Special / Event' : 'Active Specials & Events'}</span>
                        <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover/evt:text-white transition-colors ml-0.5" />
                      </Link>
                    ) : (() => {
                      const catLower = (item.category || '').toLowerCase();
                      const isDiningCat = catLower.includes('dining') || catLower.includes('restaurant') || catLower.includes('bakery') || catLower.includes('cafe');
                      const isRetailCat = catLower.includes('retail') || catLower.includes('shop') || catLower.includes('store') || catLower.includes('market');
                      const submitHref = isDiningCat ? '/submission?tab=dining' : isRetailCat ? '/submission?tab=sales' : '/submission?tab=events';
                      const submitText = isDiningCat ? 'Submit Dining Special \u2192' : isRetailCat ? 'Submit Store Sale \u2192' : 'Submit Special or Event \u2192';
                      return (
                        <Link
                          to={submitHref}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-dashed border-gray-300 text-gray-500 hover:border-lake-800 hover:text-lake-800 hover:bg-blue-50/50 transition-colors"
                          title={`Submit a special, sale, or event for ${item.name}`}
                        >
                          <Calendar className="w-3 h-3 text-gray-400" />
                          <span>{submitText}</span>
                        </Link>
                      );
                    })()}
                  </div>
                </div>

                <div className="px-5 py-3.5 -mx-5 -mb-5 mt-4 bg-lake-50/60 border-t border-lake-100 flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={gmapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-emerald-800 hover:underline flex items-center gap-1.5 group/map"
                    title={`Open ${item.name} in Google Maps`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-coral-600 shrink-0 group-hover/map:scale-110 transition-transform" />
                    <span>Directions &amp; Reviews</span>
                    <ExternalLink className="w-3 h-3 text-emerald-800 group-hover/map:text-emerald-900" />
                  </a>

                  <div className="flex items-center gap-2 flex-wrap">
                    {item.id && (
                      <button
                        type="button"
                        onClick={() => setClaimTarget(item)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1 ${
                          claimedIds.has(item.id)
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-white text-lake-800 border-lake-200 hover:bg-lake-50'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{claimedIds.has(item.id) ? 'Verified' : 'Claim'}</span>
                      </button>
                    )}
                    <Link
                      to={item.slug ? businessPath(item) : `/businesses/${generateSlug(item.name)}`}
                      className="px-4 py-1.5 rounded-full bg-lake-800 hover:bg-coral-600 text-white text-xs font-black transition-colors flex items-center gap-1.5"
                    >
                      <span>Business Page</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-12 text-center rounded-3xl bg-gray-50 border border-gray-200 mb-10">
          <Building className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <h3 className="text-base font-black text-gray-900 mb-1">No Establishments Found</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto mb-4">
            No businesses or venues match your active filters. Try resetting the alphabet filter or searching for another term.
          </p>
          <ZeroResultRescue
            query={searchTerm}
            page="directory"
            candidates={allListings.flatMap((i) => [i.name, i.category]).filter(Boolean)}
            onSelectSuggestion={(s) => setSearchTerm(s)}
            hasActiveFilters={selectedCommunity !== 'All' || hiddenGemsOnly}
            className="mb-5"
          />
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSelectedCommunity('All');
              setLetter('ALL');
            }}
            className="px-5 py-2.5 rounded-xl bg-lake-800 text-white text-xs font-bold uppercase tracking-wider"
          >
            Show All Listings
          </button>
        </div>
      )}

      {/* 7. Alphabetical Pagination Controls (50 per page) */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-white border border-gray-200 shadow-sm">
          <div className="text-xs font-bold text-gray-600">
            Page {validPage} of {totalPages} ({filteredListings.length} total listings)
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={validPage <= 1}
              onClick={() => setPage(validPage - 1)}
              className="px-3.5 py-2 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            {Array.from({ length: totalPages }).map((_, i) => {
              const pNum = i + 1;
              return (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`w-9 h-9 rounded-xl text-xs font-black transition-all ${
                    validPage === pNum
                      ? 'bg-lake-800 text-white shadow-sm'
                      : 'border border-gray-300 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {pNum}
                </button>
              );
            })}

            <button
              type="button"
              disabled={validPage >= totalPages}
              onClick={() => setPage(validPage + 1)}
              className="px-3.5 py-2 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <ClaimBusinessModal
        business={claimTarget}
        isOpen={Boolean(claimTarget)}
        alreadyClaimed={Boolean(claimTarget && claimedIds.has(claimTarget.id))}
        onClose={() => setClaimTarget(null)}
      />
    </div>
  );
}
