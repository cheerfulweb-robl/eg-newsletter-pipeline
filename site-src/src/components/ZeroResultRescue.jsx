import React, { useEffect, useMemo } from 'react';
import { MessageSquare, Sparkles } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { normalizeText, suggestDidYouMean } from '../utils/fuzzySearch';

const loggedKeys = new Set();

/**
 * Shown on zero-result search states:
 * 1. Offers up to 3 clickable "Did you mean...?" suggestions from live listings/categories
 * 2. Offers a 1-tap "Ask WEG" handoff pre-filled with the visitor's exact query
 * 3. Quietly logs the unmatched search query (once per session/query) via log_unmatched_search RPC
 */
export default function ZeroResultRescue({
  query = '',
  page = 'search',
  candidates = [],
  onSelectSuggestion = null,
  hasActiveFilters = false,
  className = '',
}) {
  const trimmed = String(query || '').trim();
  const suggestions = useMemo(
    () => suggestDidYouMean(trimmed, candidates, 3),
    [trimmed, candidates]
  );

  useEffect(() => {
    if (hasActiveFilters) return undefined;
    const norm = normalizeText(trimmed);
    if (norm.length < 3 || trimmed.length > 120) return undefined;
    // Skip logging anything resembling an email or URL
    if (/@|https?:\/\//i.test(trimmed)) return undefined;
    const key = `${page}:${norm}`;
    if (loggedKeys.has(key)) return undefined;

    const timer = setTimeout(() => {
      loggedKeys.add(key);
      Promise.resolve(
        supabase.rpc('log_unmatched_search', {
          p_query: trimmed.slice(0, 120),
          p_page: page,
        })
      ).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [trimmed, page, hasActiveFilters]);

  if (trimmed.length < 2) return null;

  const openAskAssistant = () => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('wg:open-ask-assistant', {
        detail: { query: trimmed },
      })
    );
  };

  return (
    <div className={`mt-5 pt-5 border-t border-gray-200 max-w-xl mx-auto space-y-4 text-center ${className}`.trim()}>
      {suggestions.length > 0 && onSelectSuggestion && (
        <div className="space-y-2">
          <p className="text-xs font-black uppercase tracking-wider text-slate-600 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#00008b]" aria-hidden="true" />
            <span>Did you mean:</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSuggestion(s)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-blue-50 hover:bg-[#00008b] text-[#00008b] hover:text-white border border-blue-200 text-sm font-black transition-colors cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col items-center gap-2">
        <p className="text-xs font-semibold text-slate-500">
          Still not finding what you need? Ask our local AI assistant in plain English:
        </p>
        <button
          type="button"
          onClick={openAskAssistant}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[#00008b] hover:bg-blue-900 text-white text-sm font-black transition-colors shadow-sm cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Ask WEG about &ldquo;{trimmed.slice(0, 42)}{trimmed.length > 42 ? '…' : ''}&rdquo;</span>
        </button>
      </div>
    </div>
  );
}
