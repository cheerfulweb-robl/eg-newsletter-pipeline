import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bug, Calendar as CalendarIcon, Sparkles, Mail, Plus, MessageSquare } from 'lucide-react';

/**
 * Sticky mobile/tablet bottom navigation dock shown on all public pages (hidden on desktop and admin/staff routes).
 * Order: Bugs | Events | Weekend | News | Submit | Ask
 */
export default function MobileBottomNav() {
  const { pathname } = useLocation();
  const lower = (pathname || '').toLowerCase();
  const isHidden = lower.startsWith('/admin') || lower.startsWith('/staff');

  useEffect(() => {
    if (isHidden) {
      document.documentElement.classList.remove('wg-has-bottom-bar');
      return undefined;
    }
    document.documentElement.classList.add('wg-has-bottom-bar');
    return () => document.documentElement.classList.remove('wg-has-bottom-bar');
  }, [isHidden]);

  if (isHidden) {
    return null;
  }

  return (
    <nav
      aria-label="Quick links"
      className="fixed bottom-0 inset-x-0 bg-lake-950 text-white border-t-4 border-coral-500 z-40 px-1 pb-[env(safe-area-inset-bottom)] flex items-stretch justify-around lg:hidden"
    >
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('wg:open-bug-report'))}
        aria-label="Report a bug"
        className="flex-1 min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-lake-100 hover:text-rose-300"
      >
        <Bug className="w-5 h-5 text-rose-400 shrink-0" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-tight truncate max-w-full">Bugs</span>
      </button>
      <Link
        to="/events"
        className={`flex-1 min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 min-h-[56px] ${
          lower.startsWith('/events') || lower === '/calendar'
            ? 'text-sun-300'
            : 'text-lake-100 hover:text-sun-300'
        }`}
      >
        <CalendarIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-tight truncate max-w-full">Events</span>
      </Link>
      <Link
        to="/this-weekend"
        className={`flex-1 min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 min-h-[56px] ${
          lower === '/this-weekend' || lower === '/weekend'
            ? 'text-sun-300'
            : 'text-lake-100 hover:text-sun-300'
        }`}
      >
        <Sparkles className="w-5 h-5 text-sun-300 shrink-0" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-tight truncate max-w-full">Weekend</span>
      </Link>
      <Link
        to="/subscribe"
        className={`flex-1 min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 min-h-[56px] ${
          lower === '/subscribe'
            ? 'text-sun-300'
            : 'text-lake-100 hover:text-sun-300'
        }`}
      >
        <Mail className="w-5 h-5 text-coral-300 shrink-0" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-tight truncate max-w-full">News</span>
      </Link>
      <Link
        to="/submission"
        className="flex-1 min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-white"
      >
        <span className="w-7 h-7 rounded-full bg-coral-600 text-white flex items-center justify-center shrink-0">
          <Plus className="w-4 h-4" aria-hidden="true" />
        </span>
        <span className="text-xs font-extrabold tracking-tight truncate max-w-full">Submit</span>
      </Link>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('wg:open-ask-assistant'))}
        aria-label="Open Ask WEG assistant"
        className="flex-1 min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-lake-100 hover:text-sun-300"
      >
        <MessageSquare className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-tight truncate max-w-full">Ask</span>
      </button>
    </nav>
  );
}
