// LOCKED FORM: All public, business portal, and admin forms are locked from accidental changes.
// You MUST ask for explicit user permission before making any future edits to this file.
import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Sparkles } from 'lucide-react';

/**
 * Pure state calculator for calm, one-at-a-time guided form highlighting.
 * - Admin mode (`isAdmin: true`): no field is required or highlighted as blocking.
 * - Public / owner mode: ONLY the first incomplete required field gets `next`.
 *   Completed required fields get a quiet `done`, later required fields stay `waiting`,
 *   and AI-populated fields show `autofilled` until edited.
 */
export function computeGuidedStates(items = [], { isAdmin = false, errorField = null, aiFilledKeys = new Set() } = {}) {
  const fieldStates = {};
  const sectionStats = {};
  let foundNext = false;
  let totalReq = 0;
  let doneReq = 0;

  for (const item of items) {
    const { key, section = 'main', required = false, filled = false } = item;
    if (!sectionStats[section]) {
      sectionStats[section] = { totalReq: 0, doneReq: 0, remainingReq: 0, complete: true };
    }
    const effectiveReq = Boolean(required && !isAdmin);
    const isAi = aiFilledKeys && typeof aiFilledKeys.has === 'function' && aiFilledKeys.has(key);

    if (effectiveReq) {
      totalReq += 1;
      sectionStats[section].totalReq += 1;
      if (filled) {
        doneReq += 1;
        sectionStats[section].doneReq += 1;
      } else {
        sectionStats[section].remainingReq += 1;
        sectionStats[section].complete = false;
      }
    }

    let state = 'optional';
    if (errorField && errorField === key) {
      state = 'error';
    } else if (effectiveReq) {
      if (filled) {
        state = isAi ? 'autofilled' : 'done';
      } else if (!foundNext) {
        state = 'next';
        foundNext = true;
      } else {
        state = 'waiting';
      }
    } else if (isAi && filled) {
      state = 'autofilled';
    }

    fieldStates[key] = {
      state,
      required: effectiveReq,
      filled: Boolean(filled),
    };
  }

  return {
    fieldStates,
    sectionStats,
    totalReq,
    doneReq,
    remainingCount: Math.max(0, totalReq - doneReq),
    ready: isAdmin || totalReq === doneReq,
  };
}

/**
 * Sticky mini section-progress strip. Never auto-scrolls; only scrolls when a user
 * explicitly clicks a section chip.
 */
export function GuidedProgressBar({ sections = [], sectionStats = {}, remainingCount = 0, isAdmin = false, compact = false }) {
  const scrollToSection = (id) => {
    if (typeof document === 'undefined' || !id) return;
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className={`${compact ? 'p-3' : 'p-3.5 sm:p-4'} rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5`}
      aria-label="Form completion progress"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isAdmin ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#00008b]">
            <span>Admin Mode — No Required Restrictions (Save anytime &amp; edit later)</span>
          </span>
        ) : remainingCount === 0 ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-800">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Minimum details complete — ready to submit</span>
          </span>
        ) : (
          <span className="text-sm font-black text-slate-800">
            {remainingCount} quick required {remainingCount === 1 ? 'field' : 'fields'} left
          </span>
        )}
        {!isAdmin && (
          <span className="text-xs font-bold text-slate-600">
            Follow the blue <strong className="text-[#00008b]">Next &rarr;</strong> highlight
          </span>
        )}
      </div>

      {sections.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {sections.map((sec, idx) => {
            const st = sectionStats[sec.id] || { totalReq: 0, remainingReq: 0, complete: true };
            const isOptionalOnly = isAdmin || st.totalReq === 0;
            const isDone = !isOptionalOnly && st.remainingReq === 0;
            const chipClass = isDone
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : !isOptionalOnly
                ? 'bg-white border-blue-200 text-slate-900 hover:border-[#00008b]'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400';

            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.domId || `sec-${sec.id}`)}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${chipClass}`}
              >
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-xs font-black bg-slate-100 text-slate-800 shrink-0">
                  {isDone ? <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" /> : idx + 1}
                </span>
                <span>{sec.label}</span>
                {!isOptionalOnly && st.remainingReq > 0 && (
                  <span className="text-xs font-black text-[#00008b]">({st.remainingReq})</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Numbered section card with right-aligned minimum-completion badge.
 * Supports optional collapsible mode (e.g. Menu Builder and Photos).
 */
export function GuidedSection({
  id,
  stepNumber,
  title,
  subtitle,
  stat,
  isAdmin = false,
  collapsible = false,
  open: controlledOpen,
  defaultOpen = true,
  onToggle,
  collapsedLabel,
  children,
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    if (onToggle) onToggle(next);
  };

  const totalReq = stat ? stat.totalReq : 0;
  const remainingReq = stat ? stat.remainingReq : 0;
  const isOptional = isAdmin || totalReq === 0;
  const isComplete = !isOptional && remainingReq === 0;

  const badge = isOptional ? (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-bold shrink-0">
      Optional
    </span>
  ) : isComplete ? (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black shrink-0">
      <Check className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Section complete</span>
    </span>
  ) : (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-blue-100 text-[#00008b] text-xs font-black shrink-0">
      {remainingReq} required left
    </span>
  );

  return (
    <section
      id={id}
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 scroll-mt-24"
    >
      {collapsible ? (
        <div className="space-y-1">
          <h2 className="m-0">
            <button
              type="button"
              onClick={handleToggle}
              aria-expanded={isOpen}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 text-slate-800 text-xs font-black shrink-0">
                  {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </span>
                <span className="text-base font-black text-slate-900 leading-snug">
                  {!isOpen && collapsedLabel ? collapsedLabel : `${stepNumber ? `${stepNumber}. ` : ''}${title}`}
                </span>
              </span>
              {badge}
            </button>
          </h2>
          {subtitle && <p className="text-xs text-slate-600 font-medium pl-9">{subtitle}</p>}
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            {stepNumber != null && (
              <span
                className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-black shrink-0 ${
                  isComplete ? 'bg-emerald-600 text-white' : 'bg-[#00008b] text-white'
                }`}
              >
                {isComplete ? <Check className="w-4 h-4" aria-hidden="true" /> : stepNumber}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-black text-slate-900 leading-snug">{title}</h2>
              {subtitle && <p className="text-xs text-slate-600 font-medium mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {badge}
        </div>
      )}

      {(!collapsible || isOpen) && <div className="space-y-4">{children}</div>}
    </section>
  );
}

/**
 * Calm guided wrapper around an individual form control.
 * Highlights ONLY when state === 'next' (or 'error' after submit).
 */
export function GuidedField({
  htmlFor,
  label,
  fieldState,
  required = false,
  isAdmin = false,
  error,
  hint,
  className = '',
  children,
}) {
  const st = fieldState ? fieldState.state : (required && !isAdmin ? 'waiting' : 'optional');
  const showReqStar = Boolean(required && !isAdmin);

  let boxClass = 'transition-colors';
  if (st === 'next') {
    boxClass = 'p-3.5 sm:p-4 rounded-2xl bg-blue-50/75 border border-blue-200 border-l-4 border-l-[#00008b] transition-colors';
  } else if (st === 'error') {
    boxClass = 'p-3.5 sm:p-4 rounded-2xl bg-rose-50/75 border-2 border-rose-500 transition-colors';
  } else if (st === 'autofilled') {
    boxClass = 'p-3 sm:p-3.5 rounded-2xl bg-sky-50/60 border border-sky-200 transition-colors';
  } else if (st === 'done') {
    boxClass = 'p-3 sm:p-3.5 rounded-2xl bg-white border border-emerald-200/90 transition-colors';
  }

  const showBadge = st === 'next' || st === 'done' || st === 'autofilled';

  return (
    <div className={`${boxClass} ${className}`.trim()} data-guided-state={st}>
      {(label || showBadge) && (
        <div className={`flex flex-wrap items-center ${label ? 'justify-between' : 'justify-end'} gap-2 mb-1.5`}>
          {label && (
            <label
              htmlFor={htmlFor}
              className="block text-xs font-black uppercase tracking-wider text-gray-800"
            >
              {label}{' '}
              {showReqStar ? (
                <span className="text-rose-600" aria-hidden="true">*</span>
              ) : (
                <span className="text-gray-500 font-normal normal-case tracking-normal">(Optional)</span>
              )}
            </label>
          )}

          {st === 'next' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#00008b] text-white text-xs font-black">
              Next &rarr;
            </span>
          )}
          {st === 'done' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Done</span>
            </span>
          )}
          {st === 'autofilled' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 text-xs font-bold">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Auto-filled</span>
            </span>
          )}
        </div>
      )}

      {children}

      {hint && !error && <p className="mt-1.5 text-xs text-slate-600 font-medium">{hint}</p>}
      {error && (
        <p className="mt-1.5 text-xs font-bold text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
