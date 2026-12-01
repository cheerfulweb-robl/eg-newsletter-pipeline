import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

export const THINKING_PHRASES = [
  'Turning over rocks…',
  'Picking the best of the area…',
  'Discombobulating the local directory…',
  'Generating fresh local picks…',
  'Scouring the neighbourhood…',
  'Checking every corner of town…',
  'Rounding up local favourites…',
  'Dusting off the community board…',
  'Gathering the freshest specials…',
  'Untangling the local calendar…',
  'Rummaging through the community…',
  'Polishing the results…',
];

/**
 * Cycles through playful AI-style thinking phrases while `active` is true,
 * so search & directory pages show lively activity instead of flashing "0 records".
 */
export function useThinkingPhrase(active = true, intervalMs = 1700) {
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * THINKING_PHRASES.length));

  useEffect(() => {
    if (!active) return undefined;
    setIdx((prev) => (prev + 1 + Math.floor(Math.random() * 3)) % THINKING_PHRASES.length);
    const id = setInterval(() => {
      setIdx((prev) => (prev + 1) % THINKING_PHRASES.length);
    }, intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);

  return THINKING_PHRASES[idx];
}

/**
 * Inline pill/label replacement for "(0)" count badges while loading or searching.
 */
export function ThinkingInline({ active = true, className = '' }) {
  const phrase = useThinkingPhrase(active);
  if (!active) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold ${className}`}>
      <Sparkles className="w-3.5 h-3.5 animate-pulse shrink-0" aria-hidden="true" />
      <span>{phrase}</span>
    </span>
  );
}

/**
 * Full-width friendly card replacement for empty/loading grid states so "0 records"
 * or "No results found" never flashes while results are loading or updating.
 */
export function ThinkingCard({ active = true, subtitle = 'Hang tight while we pull the latest verified local listings.' }) {
  const phrase = useThinkingPhrase(active);
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white rounded-3xl p-10 sm:p-12 text-center border border-blue-100 shadow-sm space-y-3"
    >
      <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto text-[#00008b]">
        <Sparkles className="w-7 h-7 animate-pulse" aria-hidden="true" />
      </div>
      <p className="text-lg sm:text-xl font-black text-[#00008b] tracking-tight">
        {phrase}
      </p>
      <p className="text-sm text-gray-500 font-medium max-w-md mx-auto">
        {subtitle}
      </p>
    </div>
  );
}
