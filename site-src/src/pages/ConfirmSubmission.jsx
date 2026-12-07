import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, ShieldCheck, ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '../supabaseClient';

async function readFunctionError(error, data) {
  if (data && data.error) return String(data.error);
  try {
    if (error && error.context && typeof error.context.json === 'function') {
      const parsed = await error.context.json();
      if (parsed && parsed.error) return String(parsed.error);
    }
  } catch (_) {}
  return String((error && error.message) || 'Could not confirm your submission.');
}

export default function ConfirmSubmission() {
  const [searchParams] = useSearchParams();
  const urlToken = String(searchParams.get('token') || '').trim();
  const hasValidToken = /^[0-9a-f]{48}$/i.test(urlToken);

  const [useCodeMode, setUseCodeMode] = useState(!hasValidToken);
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verified, setVerified] = useState(null);

  async function handleConfirm(e) {
    if (e) e.preventDefault();
    setErrorMsg('');
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);
    if (!hasValidToken || useCodeMode) {
      if (!/^\d{6}$/.test(cleanCode)) {
        setErrorMsg('Please enter the 6-digit confirmation code from your email.');
        return;
      }
    }

    setBusy(true);
    try {
      const record =
        hasValidToken && !useCodeMode
          ? { token: urlToken }
          : { code: cleanCode, ...(email.trim() ? { email: email.trim().toLowerCase() } : {}) };

      const { data, error } = await supabase.functions.invoke('send-email', {
        body: { formType: 'submission_verify', record },
      });
      if (error || !data?.success) {
        setErrorMsg(await readFunctionError(error, data));
        return;
      }
      setVerified(data.verified || {});
    } catch (err) {
      setErrorMsg(String(err?.message || 'Could not confirm your submission. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[70vh] bg-slate-50 py-10 px-4">
      <div className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#00008b] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-[#00008b]">
              Email Verification
            </p>
            <h1 className="text-2xl font-black text-slate-900 leading-tight">
              Confirm Your Submission
            </h1>
          </div>
        </div>

        {verified ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3 text-emerald-900">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-base leading-relaxed">
                <p className="font-black">Email confirmed!</p>
                <p className="mt-1">
                  Your {(verified.type || 'listing').toLowerCase()}{' '}
                  {verified.title ? <strong>&ldquo;{verified.title}&rdquo; </strong> : null}
                  has been sent to our editorial team for review.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              {verified.signInUrl ? (
                <a
                  href={verified.signInUrl}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-base font-black transition-colors flex-1"
                >
                  <span>Continue to My Submissions</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
              ) : (
                <Link
                  to="/my-submissions"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-base font-black transition-colors flex-1"
                >
                  <span>Go to My Submissions</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-5">
            {errorMsg && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-rose-900 text-base">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {hasValidToken && !useCodeMode ? (
              <p className="text-base text-slate-700 leading-relaxed">
                Click the button below to confirm your email address and send your submission to our editorial team.
              </p>
            ) : (
              <div className="space-y-4">
                <p className="text-base text-slate-700 leading-relaxed">
                  Enter the 6-digit confirmation code from your email to complete your submission.
                </p>
                <div>
                  <label htmlFor="confirm-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                    6-Digit Confirmation Code
                  </label>
                  <input
                    id="confirm-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="482910"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 text-base font-bold tracking-widest text-slate-900 focus:outline-none focus:border-[#00008b]"
                  />
                </div>
                <div>
                  <label htmlFor="confirm-email" className="block text-sm font-bold text-slate-800 mb-1.5">
                    Email Address (optional)
                  </label>
                  <input
                    id="confirm-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:border-[#00008b]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-5 py-3 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-base font-black inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Confirming...</span>
                </>
              ) : (
                <>
                  <span>Confirm &amp; Continue Submission</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>

            {hasValidToken && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => { setUseCodeMode((v) => !v); setErrorMsg(''); }}
                  className="min-h-[44px] px-3 py-2 text-sm font-bold text-[#00008b] hover:underline cursor-pointer"
                >
                  {useCodeMode ? 'Use confirmation link instead' : 'Or enter 6-digit code manually'}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
