import React, { useState } from 'react';
import { Utensils, ChevronDown } from 'lucide-react';

/**
 * Collapsible accordion widget for a business's Menu & Price List.
 * All sections start collapsed so long menus stay compact and scannable on mobile & desktop.
 * Supports both structured items ({ name, price, description }) and pasted raw_text sections.
 */
export default function MenuAccordion({ menuItems, menuUpdatedAt = null }) {
  const sections = Array.isArray(menuItems?.sections)
    ? menuItems.sections.filter((s) => s && (s.name || (Array.isArray(s.items) && s.items.length > 0) || String(s.raw_text || '').trim()))
    : [];
  const [openMap, setOpenMap] = useState({});

  if (sections.length === 0) return null;

  const allOpen = sections.every((_, idx) => Boolean(openMap[idx]));

  const toggleSection = (idx) => {
    setOpenMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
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
        {sections.length > 1 && (
          <button
            type="button"
            onClick={toggleAll}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#00008b] text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            {allOpen ? 'Collapse All' : 'Expand All'}
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {sections.map((sec, sIdx) => {
          const isOpen = Boolean(openMap[sIdx]);
          const items = Array.isArray(sec.items) ? sec.items.filter((it) => it && String(it.name || '').trim()) : [];
          const rawText = String(sec.raw_text || '').trim();
          const title = String(sec.name || `Menu Section ${sIdx + 1}`).trim();
          const itemCount = items.length;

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
                  {itemCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-600 shrink-0">
                      {itemCount} {itemCount === 1 ? 'item' : 'items'}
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
                  {items.length > 0 ? (
                    <ul className="divide-y divide-gray-200/80">
                      {items.map((item, iIdx) => (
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
    </div>
  );
}
