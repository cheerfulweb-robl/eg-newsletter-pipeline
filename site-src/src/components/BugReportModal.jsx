// LOCKED FORM: All public, business portal, and admin forms are locked from accidental changes.
// You MUST ask for explicit user permission before making any future edits to this file.
import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "../supabaseClient";
import { GuidedField, GuidedProgressBar, computeGuidedStates } from "./forms/GuidedFormPrimitives";

export default function BugReportModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pageUrl, setPageUrl] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPageUrl(window.location.href);
    }
  }, [isOpen]);

  useEffect(() => {
    const onOpen = () => setIsOpen(true);
    window.addEventListener("wg:open-bug-report", onOpen);
    return () => window.removeEventListener("wg:open-bug-report", onOpen);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setIsOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  const charCount = message.trim().length;
  const isValidLength = charCount >= 10 && message.length <= 500;

  const guided = useMemo(() => computeGuidedStates([
    { key: 'message', section: 'main', required: true, filled: isValidLength },
  ]), [isValidLength]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValidLength) {
      setErrorMsg("Please describe what went wrong (at least 10 characters, max 500).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    const reportData = {
      name: name.trim() || "Community Resident",
      email: email.trim(),
      page_url: pageUrl.trim(),
      message: message.trim(),
      recipient: "contact@welcomeeg.ca",
      created_at: new Date().toISOString(),
      status: "new"
    };

    // 1. Dispatch email directly to robert@welcomeeg.ca via server endpoint
    let delivered = false;
    try {
      const res = await fetch("/api/send_bug_report.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reportData)
      });
      delivered = res.ok && (await res.json().catch(() => ({}))).success === true; // 200 alone is not enough
    } catch (apiErr) {
      console.warn("Bug report server API dispatch notice:", apiErr);
    }

    // 2. Try Supabase insert if table exists
    try {
      if (supabase) {
        const { error: insErr } = await supabase.from("bug_reports").insert([reportData]);
        if (!insErr) delivered = true;
      }
    } catch (err) {
      console.warn("Supabase bug report insert skipped:", err);
    }

    // 3. Local fallback storage
    try {
      const existing = JSON.parse(localStorage.getItem("wg_bug_reports") || "[]");
      existing.unshift(reportData);
      localStorage.setItem("wg_bug_reports", JSON.stringify(existing.slice(0, 50)));
    } catch (e) {}

    setIsSubmitting(false);
    if (!delivered) {
      setErrorMsg("Sorry, your report could not be sent. Please email contact@welcomeeg.ca instead.");
      return;
    }
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setIsOpen(false);
      setMessage("");
      setName("");
      setEmail("");
    }, 3500);
  };

  return (
    <>
      {/* Fixed Button on Lower Left Side: Desktop only (mobile/tablet uses Bugs button in bottom nav) */}
      <div className="hidden lg:block fixed bottom-6 left-6 z-40">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-1.5 sm:gap-2.5 bg-slate-900/95 hover:bg-rose-700 text-white px-3 py-2 sm:px-4 sm:py-2.5 rounded-full shadow-2xl border-2 border-rose-500/80 font-black text-[11px] sm:text-xs uppercase tracking-wider transition-all duration-200 hover:scale-105 active:scale-95 group focus:outline-none focus:ring-4 focus:ring-rose-500/40"
          title="Report an issue or bug with the website or newsletter"
        >
          <span className="text-base group-hover:rotate-12 transition-transform">🐞</span>
          <span className="font-extrabold">Bug Reports</span>
        </button>
      </div>

      {/* Modal Backdrop & Form */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-slate-950/75 pt-6 pb-8 px-4 backdrop-blur-sm animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bug-report-title"
          onClick={(e) => { if (e.target === e.currentTarget) setIsOpen(false); }}
        >
          <div className="bg-white w-full max-w-lg rounded-2xl border-2 border-slate-900 shadow-2xl p-6 md:p-8 relative max-h-[90vh] overflow-y-auto">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 text-2xl font-bold leading-none"
              aria-label="Close"
            >
              &times;
            </button>

            {submitted ? (
              <div className="text-center py-8 space-y-3">
                <span className="text-5xl block animate-bounce">✅</span>
                <h3 className="text-2xl font-black text-slate-900">Bug Report Dispatched</h3>
                <p className="text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
                  Thank you! Your report has been delivered to{" "}
                  <strong className="text-blue-900">robert@welcomeeg.ca</strong>. Our technical team is reviewing it right away.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <div className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 text-xs font-black uppercase px-2.5 py-0.5 rounded">
                    <span>🐞 Direct Issue Feedback</span>
                  </div>
                  <h3 id="bug-report-title" className="text-xl font-black text-slate-900 mt-2">Report a Website or Newsletter Bug</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Notice something broken, a wrong date, or display bug? Messages are routed directly to{" "}
                    <strong className="text-slate-700">robert@welcomeeg.ca</strong>.
                  </p>
                </div>

                {errorMsg && (
                  <div role="alert" className="bg-rose-50 border border-rose-300 text-rose-800 text-sm font-bold p-3 rounded-lg">
                    {errorMsg}
                  </div>
                )}

                <GuidedProgressBar compact remainingCount={guided.remainingCount} />

                {/* Bug Message (ONLY required field — minimal!) */}
                <GuidedField
                  htmlFor="bug-message"
                  label="Bug Details & Description"
                  fieldState={guided.fieldStates.message}
                  required
                  hint={`${message.length} / 500 characters (at least 10 required)`}
                >
                  <textarea
                    id="bug-message"
                    rows={4}
                    required
                    minLength={10}
                    maxLength={500}
                    placeholder="Explain what went wrong, which button or link was clicked, or what incorrect text you noticed..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-3 text-base sm:text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#00008b]"
                  />
                </GuidedField>

                {/* Optional Contact & URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <GuidedField htmlFor="bug-name" label="Your Name" required={false}>
                    <input
                      id="bug-name"
                      type="text"
                      placeholder="Optional"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00008b]"
                    />
                  </GuidedField>
                  <GuidedField htmlFor="bug-email" label="Your Email" required={false}>
                    <input
                      id="bug-email"
                      type="email"
                      placeholder="Optional (for follow-up)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00008b]"
                    />
                  </GuidedField>
                </div>

                <GuidedField htmlFor="bug-url" label="Page URL" required={false}>
                  <input
                    id="bug-url"
                    type="url"
                    value={pageUrl}
                    onChange={(e) => setPageUrl(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#00008b]"
                  />
                </GuidedField>

                {/* Action Buttons */}
                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!isValidLength || isSubmitting}
                    className="px-6 py-2 text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-lg shadow transition-colors flex items-center gap-2"
                  >
                    {isSubmitting ? "Submitting..." : "Send Bug Report →"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
