import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, PauseCircle, PlayCircle, Plus, Pencil, Trash2, UtensilsCrossed, Tag } from 'lucide-react';
import { supabase } from '../../supabaseClient';

function fmtDate(val) {
  if (!val) return '—';
  const s = String(val).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(`${s}T12:00:00Z`);
  return isNaN(d) ? s : d.toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
}

function itemTabFromCategory(cat) {
  const c = String(cat || '').toLowerCase().trim();
  if (['dining', 'restaurant', 'food_and_drink', 'dining_deals'].includes(c)) return 'dining';
  if (['sale', 'sales', 'local_sales', 'special_sale', 'sales_deal'].includes(c)) return 'sale';
  return 'event';
}

function categoryBadge(tab) {
  if (tab === 'dining') return { label: 'Dining / Menu', cls: 'bg-amber-100 text-amber-900 border-amber-200', Icon: UtensilsCrossed };
  if (tab === 'sale') return { label: 'Sale / Deal', cls: 'bg-emerald-100 text-emerald-900 border-emerald-200', Icon: Tag };
  return { label: 'Event', cls: 'bg-blue-100 text-blue-900 border-blue-200', Icon: Calendar };
}

function statusBadge(status) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'approved') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (s === 'paused') return 'bg-slate-100 text-slate-700 border-slate-300';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

/**
 * Displays and manages all vendor_events (menus, dining specials, events, sales)
 * connected to a directory_listings business inside the Business Workspace.
 */
export default function ConnectedBusinessItems({ businessId, businessName, isAdmin, currentReturnUrl }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const loadItems = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setErrMsg('');
    try {
      const safeName = String(businessName || '').trim();
      const ors = [`directory_listing_id.eq.${businessId}`, `venue_directory_listing_id.eq.${businessId}`];
      if (safeName) ors.push(`business_name.ilike.${safeName}`);

      let res = await supabase
        .from('vendor_events')
        .select('id, slug, title, category, business_name, status, image_url, event_date_label, expires_after, created_at, updated_at')
        .or(ors.join(','))
        .order('created_at', { ascending: false })
        .limit(100);

      if (res.error && /updated_at/.test(res.error.message || '')) {
        res = await supabase
          .from('vendor_events')
          .select('id, slug, title, category, business_name, status, image_url, event_date_label, expires_after, created_at')
          .or(ors.join(','))
          .order('created_at', { ascending: false })
          .limit(100);
      }
      if (res.error) throw res.error;
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setErrMsg(err?.message || 'Unable to load connected items.');
    } finally {
      setLoading(false);
    }
  }, [businessId, businessName]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const role = isAdmin ? 'admin' : 'owner';
  const ret = currentReturnUrl || '/staff/businesses.html';

  const openEditor = (tab, id = '') => {
    const params = new URLSearchParams();
    params.set('tab', tab);
    params.set('workspace', '1');
    params.set('role', role);
    params.set('mode', id ? 'edit' : 'create');
    if (id) params.set('id', id);
    if (!id) {
      params.set('businessId', businessId);
      if (businessName) params.set('businessName', businessName);
    }
    params.set('return', ret);
    navigate(`/submission?${params.toString()}`);
  };

  const setStatus = async (item, nextStatus) => {
    setBusyId(item.id);
    setErrMsg('');
    try {
      const { error } = await supabase
        .from('vendor_events')
        .update({ status: nextStatus })
        .eq('id', item.id);
      if (error) throw error;
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: nextStatus, updated_at: new Date().toISOString() } : x)));
    } catch (err) {
      setErrMsg(err?.message || 'Failed to update status.');
    } finally {
      setBusyId('');
    }
  };

  const deleteItem = async (item) => {
    if (!window.confirm(`Delete "${item.title}" permanently?`)) return;
    setBusyId(item.id);
    setErrMsg('');
    try {
      const { error } = await supabase.from('vendor_events').delete().eq('id', item.id);
      if (error) throw error;
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } catch (err) {
      setErrMsg(err?.message || 'Failed to delete item.');
    } finally {
      setBusyId('');
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h3 className="text-base sm:text-lg font-black text-slate-900">
            Connected Menus, Specials, Events &amp; Sales ({items.length})
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Manage every menu, dining special, event, and sale linked to this business from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openEditor('dining')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 text-white text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Menu / Special</span>
          </button>
          <button
            type="button"
            onClick={() => openEditor('event')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Event</span>
          </button>
          <button
            type="button"
            onClick={() => openEditor('sale')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Sale</span>
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold">
          {errMsg}
        </div>
      )}

      {loading ? (
        <p className="text-sm font-semibold text-slate-600 py-4">Loading connected items&hellip;</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-600 py-2">
          No menus, specials, events, or sales are connected to this business yet. Use the buttons above to add one.
        </p>
      ) : (
        <div className="grid gap-3">
          {items.map((item) => {
            const tab = itemTabFromCategory(item.category);
            const badge = categoryBadge(tab);
            const BadgeIcon = badge.Icon;
            const isExpired = Boolean(item.expires_after && String(item.expires_after).slice(0, 10) < todayIso);
            const missingExpiry = !item.expires_after;
            const busy = busyId === item.id;

            return (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                      <BadgeIcon className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-black border ${badge.cls}`}>
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badge.label}</span>
                      </span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black uppercase border ${statusBadge(item.status)}`}>
                        {item.status || 'pending'}
                      </span>
                      {missingExpiry && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                          No Expiry Set
                        </span>
                      )}
                      {isExpired && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-rose-100 text-rose-900 border border-rose-300">
                          Expired
                        </span>
                      )}
                    </div>
                    <p className="text-base font-black text-slate-900 break-words">{item.title}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Added: {fmtDate(item.created_at)}
                      </span>
                      <span>Updated: {fmtDate(item.updated_at || item.created_at)}</span>
                      <span className={missingExpiry || isExpired ? 'text-rose-700 font-bold' : ''}>
                        Expires: {fmtDate(item.expires_after)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditor(tab, item.id)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  {isAdmin && item.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(item, 'approved')}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  )}

                  {item.status === 'approved' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(item, 'paused')}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  ) : isAdmin && item.status === 'paused' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(item, 'approved')}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  ) : null}

                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deleteItem(item)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
