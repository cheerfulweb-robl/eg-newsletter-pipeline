import React, { useState, useMemo } from 'react';
import { Utensils, ChevronDown, Search, X } from 'lucide-react';

/**
 * Collapsible accordion widget for a business's Menu & Price List.
 * Starts collapsed, opens one section at a time (unless Expand All is used),
 * caps very long sections at 10 items with "Show all", and shows an in-menu
 * search bar when the menu has 12+ items or 4+ sections.
 */
export default function MenuAccordion({ menuItems, menuUpdatedAt = null }) {
  const sections = useMemo(
    () =>
      Array.isArray(menuItems?.sections)
        ? menuItems.sections.filter((s) => s && (s.name || (Array.isArray(s.items) && s.items.length > 0) || String(s.raw_text || '').trim()))
        : [],
    [menuItems]
  );
  const [openMap, setOpenMap] = useState({});
  const [showAllMap, setShowAllMap] = useState({});
  const [query, setQuery] = useState('');

  if (sections.length === 0) return null;

  const totalItems = sections.reduce((sum, s) => sum + (Array.isArray(s.items) ? s.items.length : 0), 0);
  const showSearch = totalItems >= 12 || sections.length >= 4;
  const q = query.trim().toLowerCase();
  const allOpen = sections.every((_, idx) => Boolean(openMap[idx]));

  const toggleSection = (idx) => {
    setOpenMap((prev) => (prev[idx] ? {} : { [idx]: true }));
  };

  const toggleAll = () => {
    if (allOpen) {
      setOpenMap({});
    } else {
      const next = {};
      sections.forEach((_, idx) => { next[idx] = true; });
      setOpenMap(next);
    }
  };

  const visibleSections = sections
    .map((sec, sIdx) => {
      const allItems = Array.isArray(sec.items) ? sec.items.filter((it) => it && String(it.name || '').trim()) : [];
      const rawText = String(sec.raw_text || '').trim();
      const title = String(sec.name || `Menu Section ${sIdx + 1}`).trim();
      if (!q) return { sIdx, title, items: allItems, rawText, totalCount: allItems.length };
      const titleHit = title.toLowerCase().includes(q);
      const matchedItems = titleHit
        ? allItems
        : allItems.filter((it) => `${it.name || ''} ${it.description || ''} ${it.price || ''}`.toLowerCase().includes(q));
      const matchedRaw = rawText
        ? (titleHit ? rawText : rawText.split(/\r?\n/).filter((ln) => ln.toLowerCase().includes(q)).join('\n'))
        : '';
      if (!matchedItems.length && !matchedRaw) return null;
      return { sIdx, title, items: matchedItems, rawText: matchedRaw, totalCount: matchedItems.length };
    })
    .filter(Boolean);

  return (
    <div className="space-y-3 pt-4 border-t border-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-black uppercase tracking-wider text-gray-900 flex items-center gap-2">
            <Utensils className="w-4 h-4 text-[#00008b]" /> Menu &amp; Price List
          </h3>
          {menuUpdatedAt && (
            <span className="text-xs font-semibold text-gray-500">
              Updated {new Date(menuUpdatedAt).toLocaleDateString('en-CA')}
            </span>
          )}
        </div>
        {sections.length > 1 && !q && (
          <button
            type="button"
            onClick={toggleAll}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#00008b] text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            {allOpen ? 'Collapse All' : 'Expand All'}
          </button>
        )}
      </div>

      {showSearch && (
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search menu (e.g. latte, panini, gluten free)..."
            aria-label="Search menu items"
            className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl border border-slate-300 bg-white text-base text-gray-900 focus:outline-none focus:border-[#00008b]"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear menu search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {visibleSections.length === 0 ? (
        <p className="text-base text-gray-600 py-3">No menu items match &ldquo;{query.trim()}&rdquo;.</p>
      ) : (
        <div className="space-y-2.5">
          {visibleSections.map(({ sIdx, title, items, rawText, totalCount }) => {
            const isOpen = q ? true : Boolean(openMap[sIdx]);
            const showAll = q || Boolean(showAllMap[sIdx]) || items.length <= 12;
            const shownItems = showAll ? items : items.slice(0, 10);

            return (
              <div key={sIdx} className="rounded-2xl border border-gray-200 bg-gray-50/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection(sIdx)}
                  aria-expanded={isOpen}
                  className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-gray-100/80 transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-base font-black text-[#00008b] break-words">{title}</span>
                    {totalCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-600 shrink-0">
                        {totalCount} {totalCount === 1 ? 'item' : 'items'}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-[#00008b] shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-gray-200/80 bg-white">
                    {shownItems.length > 0 ? (
                      <>
                        <ul className="divide-y divide-gray-200/80">
                          {shownItems.map((item, iIdx) => (
                            <li key={iIdx} className="py-2.5 first:pt-1 last:pb-0">
                              <div className="flex items-baseline justify-between gap-3">
                                <span className="text-base font-bold text-gray-900 break-words">{item.name}</span>
                                {item.price && (
                                  <span className="text-base font-black text-emerald-800 shrink-0 whitespace-nowrap">{item.price}</span>
                                )}
                              </div>
                              {item.description && (
                                <p className="text-sm text-gray-600 mt-0.5 leading-relaxed whitespace-pre-line">{item.description}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                        {!showAll && (
                          <button
                            type="button"
                            onClick={() => setShowAllMap((prev) => ({ ...prev, [sIdx]: true }))}
                            className="mt-3 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#00008b] text-sm font-black cursor-pointer"
                          >
                            Show all {items.length} items
                          </button>
                        )}
                      </>
                    ) : rawText ? (
                      <div className="text-base text-gray-800 leading-relaxed whitespace-pre-line pt-1">
                        {rawText}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
