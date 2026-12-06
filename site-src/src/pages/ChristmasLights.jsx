import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Sparkles,
  MapPin,
  List as ListIcon,
  Map as MapIcon,
  Heart,
  Navigation,
  PlusCircle,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Clock,
  X,
} from 'lucide-react';
import { MUNICIPALITY, SITE_DOMAIN, SITE_NAME, GEO } from '../config/siteConfig';

const MAPS_SUPABASE_URL = (
  import.meta.env.VITE_MAPS_SUPABASE_URL || 'https://dtyyptbqbwvwxvtexenr.supabase.co'
).replace(/\/$/, '');
const MAPS_SUPABASE_ANON =
  import.meta.env.VITE_MAPS_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR0eXlwdGJxYnd2d3h2dGV4ZW5yIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE0NDMwOTcsImV4cCI6MjEwNzAxOTA5N30.G3KS7eEv6JDU_yJdRb-t_r4STHqaYNGx1clVugdi-ts';
const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

const ALL_COMMUNITIES = [
  { slug: 'keswick', name: 'Keswick', municipality: 'Georgina' },
  { slug: 'sutton', name: 'Sutton', municipality: 'Georgina' },
  { slug: 'jacksons-point', name: "Jackson's Point", municipality: 'Georgina' },
  { slug: 'pefferlaw', name: 'Pefferlaw', municipality: 'Georgina' },
  { slug: 'willow-beach', name: 'Willow Beach', municipality: 'Georgina' },
  { slug: 'holland-landing', name: 'Holland Landing', municipality: 'East Gwillimbury' },
  { slug: 'sharon', name: 'Sharon', municipality: 'East Gwillimbury' },
  { slug: 'queensville', name: 'Queensville', municipality: 'East Gwillimbury' },
  { slug: 'mount-albert', name: 'Mount Albert', municipality: 'East Gwillimbury' },
];

const FEATURE_OPTIONS = [
  { id: 'music', label: 'Synced to Music' },
  { id: 'animated', label: 'Animated Lights' },
  { id: 'traditional', label: 'Traditional / Classic' },
  { id: 'inflatables', label: 'Inflatables' },
  { id: 'accessible', label: 'Accessible Viewing' },
];

const LIGHT_ICON = L.divIcon({
  className: 'cm-light-marker',
  html: '<div style="width:28px;height:28px;border-radius:9999px;background:#b91c1c;border:2px solid #fde047;color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 2px 6px rgba(0,0,0,0.35);">✨</div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function PinSelector({ position, onSelect }) {
  const map = useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  useEffect(() => {
    if (Array.isArray(position) && position[0] && position[1]) {
      map.flyTo(position, Math.max(map.getZoom(), 14), { duration: 0.5 });
    }
  }, [map, position?.[0], position?.[1]]);
  return position ? <Marker position={position} icon={LIGHT_ICON} /> : null;
}

function MapAutoResize({ viewMode, center }) {
  const map = useMap();
  const prevCenterRef = useRef(center);
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(t);
  }, [map, viewMode]);
  useEffect(() => {
    const [lat, lng] = center || [];
    const [pLat, pLng] = prevCenterRef.current || [];
    if (lat !== pLat || lng !== pLng) {
      prevCenterRef.current = center;
      map.setView(center, map.getZoom());
    }
  }, [map, center]);
  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(container);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function isStaleDisplay(lastConfirmedAt) {
  if (!lastConfirmedAt) return false;
  const ms = Date.now() - new Date(lastConfirmedAt).getTime();
  return Number.isFinite(ms) && ms > 14 * 86400 * 1000;
}

async function stripExifAndResize(file) {
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const qualities = [0.84, 0.72, 0.6, 0.48, 0.36];
  let blob = null;
  for (let pass = 0; pass < 3; pass++) {
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    for (const q of qualities) {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', q));
      if (blob && blob.size <= 150 * 1024) break;
    }
    if (blob && blob.size <= 150 * 1024) break;
    scale *= 0.75;
  }
  const buf = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  const sha256 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return { blob, sha256, ext: 'webp', mime: 'image/webp' };
}

export default function ChristmasLights() {
  const { community: routeCommunity } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [displays, setDisplays] = useState([]);
  const [tours, setTours] = useState([]);
  const [sponsors, setSponsors] = useState([]);
  const [voteCounts, setVoteCounts] = useState({});
  const [tourMinutes, setTourMinutes] = useState(60);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [regionScope, setRegionScope] = useState('all');
  const [selectedCommunity, setSelectedCommunity] = useState(routeCommunity || 'all');
  const [selectedFeature, setSelectedFeature] = useState('all');
  const [viewMode, setViewMode] = useState('split');
  const [favourites, setFavourites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cm_lights_favs') || '[]');
    } catch {
      return [];
    }
  });
  const [verifyBanner, setVerifyBanner] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [addressLookupMsg, setAddressLookupMsg] = useState(null);
  const [addressLookingUp, setAddressLookingUp] = useState(false);

  async function handleFindAddressOnMap() {
    const raw = String(form.address || '').trim();
    if (raw.length < 4) {
      setAddressLookupMsg({ tone: 'error', text: 'Enter a street address or area first (e.g. 19000 Leslie St, Sharon).' });
      return;
    }
    setAddressLookingUp(true);
    setAddressLookupMsg(null);
    setSubmitError('');
    try {
      const comm = ALL_COMMUNITIES.find((c) => c.slug === form.community_slug);
      const q = /ontario|canada|york/i.test(raw) ? raw : `${raw}, ${comm?.name || 'York Region'}, Ontario, Canada`;
      const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ca&q=${encodeURIComponent(q)}`);
      const rows = resp.ok ? await resp.json() : [];
      if (Array.isArray(rows) && rows[0]?.lat && rows[0]?.lon) {
        const lat = parseFloat(rows[0].lat);
        const lon = parseFloat(rows[0].lon);
        setForm((prev) => ({ ...prev, pinLat: lat, pinLon: lon }));
        setAddressLookupMsg({ tone: 'ok', text: `📍 Found on map (${rows[0].display_name.split(',').slice(0, 2).join(', ')}). Tap the map to fine-tune.` });
      } else {
        setAddressLookupMsg({ tone: 'error', text: 'Could not locate that address automatically — please tap the map below to drop a pin.' });
      }
    } catch {
      setAddressLookupMsg({ tone: 'error', text: 'Map search is temporarily unavailable — please tap the map below to drop a pin.' });
    } finally {
      setAddressLookingUp(false);
    }
  }

  // Submit modal state
  const [showSubmit, setShowSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef(null);
  const turnstileWidgetIdRef = useRef(null);
  const [form, setForm] = useState({
    nomination_kind: 'homeowner',
    title: '',
    address: '',
    community_slug: ALL_COMMUNITIES.find((c) => c.municipality === MUNICIPALITY)?.slug || 'keswick',
    viewing_hours: '5:00 PM – 10:00 PM nightly',
    description: '',
    email: '',
    consent_exact_address: true,
    features: [],
    pinLat: null,
    pinLon: null,
  });
  const [photoFiles, setPhotoFiles] = useState([]);
  const [submitPulseDismissed, setSubmitPulseDismissed] = useState(false);

  // Report / Takedown modal state
  const [reportTarget, setReportTarget] = useState(null);
  const [reportKind, setReportKind] = useState('remove_homeowner');
  const [reportDetails, setReportDetails] = useState('');
  const [editRequestTarget, setEditRequestTarget] = useState(null);
  const [editRequestEmail, setEditRequestEmail] = useState('');
  const [editRequestMsg, setEditRequestMsg] = useState('');
  const [editRequestSending, setEditRequestSending] = useState(false);
  const [editToken, setEditToken] = useState('');
  const [ownerEditForm, setOwnerEditForm] = useState(null);
  const [ownerEditSaving, setOwnerEditSaving] = useState(false);

  useEffect(() => {
    const etok = searchParams.get('edit_token');
    if (!etok) return;
    setEditToken(etok);
    fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'load_edit_display', token: etok }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d?.display) {
          setOwnerEditForm({
            title: d.display.title || '',
            viewing_hours: d.display.viewing_hours || '',
            description: d.display.description || '',
            features: Array.isArray(d.display.features) ? d.display.features : [],
            hide_exact_address: d.display.public_precision !== 'exact',
            public_address_label: d.display.public_address_label || '',
          });
        } else {
          setVerifyBanner(d?.error || 'Magic Edit Link is invalid or expired.');
        }
        searchParams.delete('edit_token');
        setSearchParams(searchParams, { replace: true });
      })
      .catch(() => setVerifyBanner('Could not load your display right now. Please try again.'));
  }, []);

  useEffect(() => {
    const token = searchParams.get('verify');
    if (!token) return;
    fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify_email', token }),
    })
      .then((r) => r.json())
      .then((d) => {
        setVerifyBanner(
          d?.ok
            ? 'Email verified! Your York Region Lights submission is now in our moderation queue.'
            : d?.error || 'Verification link is invalid or expired.'
        );
        searchParams.delete('verify');
        setSearchParams(searchParams, { replace: true });
      })
      .catch(() => setVerifyBanner('Could not verify email right now. Please try again.'));
  }, []);

  async function loadDisplays() {
    setLoading(true);
    setError('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/rest/v1/rpc/cm_get_public_displays`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          apikey: MAPS_SUPABASE_ANON,
          Authorization: `Bearer ${MAPS_SUPABASE_ANON}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_season_slug: 'light-up-york-region-2026',
          p_municipality: regionScope === 'local' ? MUNICIPALITY : null,
        }),
      });
      if (!resp.ok) throw new Error('Unable to load displays right now.');
      const rows = await resp.json();
      setDisplays(Array.isArray(rows) ? rows : []);

      // Load optional Bite 5 tours, sponsors, and vote counts (best-effort)
      const headers = {
        apikey: MAPS_SUPABASE_ANON,
        Authorization: `Bearer ${MAPS_SUPABASE_ANON}`,
        'Content-Type': 'application/json',
      };
      Promise.all([
        fetch(`${MAPS_SUPABASE_URL}/rest/v1/rpc/cm_get_public_tours`, { method: 'POST', headers, body: JSON.stringify({ p_season_slug: 'light-up-york-region-2026' }) }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
        fetch(`${MAPS_SUPABASE_URL}/rest/v1/rpc/cm_get_public_sponsors`, { method: 'POST', headers, body: JSON.stringify({ p_season_slug: 'light-up-york-region-2026', p_site_id: SITE_DOMAIN }) }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
        fetch(`${MAPS_SUPABASE_URL}/rest/v1/rpc/cm_get_vote_counts`, { method: 'POST', headers, body: JSON.stringify({ p_season_slug: 'light-up-york-region-2026' }) }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ]).then(([tRows, sRows, vRows]) => {
        if (Array.isArray(tRows)) setTours(tRows);
        if (Array.isArray(sRows)) setSponsors(sRows);
        if (Array.isArray(vRows)) {
          const map = {};
          vRows.forEach((v) => {
            if (!map[v.display_id]) map[v.display_id] = {};
            map[v.display_id][v.category] = Number(v.vote_count || 0);
          });
          setVoteCounts(map);
        }
      });
    } catch (e) {
      setError(e?.name === 'AbortError' ? 'Loading timed out. Please refresh to try again.' : (e.message || 'Failed to load displays.'));
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDisplays();
  }, [regionScope]);

  // Render Cloudflare Turnstile when Submit or Owner Edit Request modal opens
  useEffect(() => {
    if ((!showSubmit && !editRequestTarget) || !TURNSTILE_SITE_KEY || !turnstileRef.current) return;
    const renderWidget = () => {
      if (window.turnstile && turnstileRef.current) {
        turnstileRef.current.innerHTML = '';
        turnstileWidgetIdRef.current = window.turnstile.render(turnstileRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (tok) => setTurnstileToken(tok),
          'expired-callback': () => setTurnstileToken(''),
          'error-callback': () => setTurnstileToken(''),
        });
      }
    };
    if (window.turnstile) {
      renderWidget();
    } else {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = renderWidget;
      document.head.appendChild(s);
    }
    return () => {
      if (turnstileWidgetIdRef.current !== null && window.turnstile?.remove) {
        window.turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [showSubmit, editRequestTarget]);

  async function handleRequestEditLink(e) {
    e.preventDefault();
    if (!editRequestTarget) return;
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setEditRequestMsg('Please complete the human verification check below.');
      return;
    }
    setEditRequestSending(true);
    setEditRequestMsg('');
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_edit_link',
          display_id: editRequestTarget.id,
          email: editRequestEmail.trim().toLowerCase(),
          turnstile_token: turnstileToken,
        }),
      });
      const data = await resp.json();
      setEditRequestMsg(data?.message || data?.error || 'Request sent.');
      setTurnstileToken('');
    } catch {
      setEditRequestMsg('Could not send Magic Edit Link right now.');
    } finally {
      setEditRequestSending(false);
    }
  }

  async function handleOwnerEditSave(e) {
    e.preventDefault();
    if (!ownerEditForm || !editToken) return;
    setOwnerEditSaving(true);
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_edit_display',
          token: editToken,
          title: ownerEditForm.title,
          viewing_hours: ownerEditForm.viewing_hours,
          description: ownerEditForm.description,
          features: ownerEditForm.features,
          hide_exact_address: ownerEditForm.hide_exact_address,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setVerifyBanner(data?.error || 'Could not save changes.');
      } else {
        setVerifyBanner(
          ownerEditForm.hide_exact_address
            ? 'Display updated! Your exact street number is now hidden (street/area only).'
            : 'Your light display has been updated!'
        );
        setOwnerEditForm(null);
        setEditToken('');
        loadDisplays();
      }
    } catch {
      setVerifyBanner('Could not save display changes right now.');
    } finally {
      setOwnerEditSaving(false);
    }
  }

  const filtered = useMemo(() => {
    return displays.filter((d) => {
      if (selectedCommunity !== 'all' && d.community_slug !== selectedCommunity) return false;
      if (selectedFeature !== 'all' && !(Array.isArray(d.features) && d.features.includes(selectedFeature))) return false;
      return true;
    });
  }, [displays, selectedCommunity, selectedFeature]);

  function toggleFav(id) {
    const next = favourites.includes(id) ? favourites.filter((x) => x !== id) : [...favourites, id];
    setFavourites(next);
    try {
      localStorage.setItem('cm_lights_favs', JSON.stringify(next));
    } catch {}
  }

  async function castVote(displayId, category) {
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vote', display_id: displayId, category }),
      });
      const data = await resp.json();
      setActionMsg(data?.ok ? 'Vote recorded!' : data?.error || 'Could not record vote.');
      if (data?.ok) loadDisplays();
    } catch {
      setActionMsg('Unable to cast vote right now.');
    }
  }

  const plannedTourUrl = useMemo(() => {
    const maxStops = tourMinutes <= 30 ? 4 : tourMinutes <= 60 ? 6 : tourMinutes <= 90 ? 8 : 9;
    const stops = filtered.slice(0, maxStops);
    if (stops.length < 2) return null;
    const origin = `${stops[0].public_lat},${stops[0].public_lon}`;
    const dest = `${stops[stops.length - 1].public_lat},${stops[stops.length - 1].public_lon}`;
    const waypoints = stops.slice(1, -1).map((s) => `${s.public_lat},${s.public_lon}`).join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}${waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ''}&travelmode=driving`;
  }, [filtered, tourMinutes]);

  async function sendConfirmation(displayId, subAction) {
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'report_or_remove', sub_action: subAction, display_id: displayId }),
      });
      const data = await resp.json();
      setActionMsg(data?.ok ? 'Thanks! Your confirmation has been recorded.' : data?.error || 'Could not record confirmation.');
      if (data?.ok) loadDisplays();
    } catch {
      setActionMsg('Unable to send confirmation right now.');
    }
  }

  async function handleSubmitDisplay(e) {
    e.preventDefault();
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setSubmitError('Please complete the human verification check below before submitting.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setSubmitSuccess('');
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit',
          turnstile_token: turnstileToken,
          source_site_id: SITE_DOMAIN,
          idempotency_key: `${SITE_DOMAIN}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          nomination_kind: form.nomination_kind,
          title: form.title,
          address: form.address,
          community_slug: form.community_slug,
          viewing_hours: form.viewing_hours,
          description: form.description,
          email: form.email,
          consent_exact_address: form.nomination_kind === 'homeowner' ? form.consent_exact_address : false,
          features: form.features,
          lat: form.pinLat,
          lon: form.pinLon,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) throw new Error(data?.error || 'Submission failed.');

      for (const file of photoFiles.slice(0, 3)) {
        const clean = await stripExifAndResize(file);
        const authRes = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'authorize_upload',
            submission_id: data.submission_id,
            ext: clean.ext,
            sha256: clean.sha256,
            alt_text: form.title,
          }),
        });
        const authData = await authRes.json();
        if (authData?.ok && authData.signed_url) {
          await fetch(authData.signed_url, {
            method: 'PUT',
            headers: { 'Content-Type': clean.mime || 'image/webp' },
            body: clean.blob,
          });
        }
      }

      setShowSubmit(false);
      setPhotoFiles([]);
      setSubmitPulseDismissed(false);
      setTurnstileToken('');
      setForm((prev) => ({ ...prev, title: '', address: '', description: '', features: [], pinLat: null, pinLon: null }));
      setActionMsg('Submitted! Please check your email and click the verification link within 48 hours.');
    } catch (err) {
      setSubmitError(err.message || 'Could not submit display.');
      setTurnstileToken('');
      if (turnstileWidgetIdRef.current !== null && window.turnstile?.reset) {
        try { window.turnstile.reset(turnstileWidgetIdRef.current); } catch {}
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      const resp = await fetch(`${MAPS_SUPABASE_URL}/functions/v1/maps-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'report_or_remove',
          sub_action: reportKind,
          display_id: reportTarget.id,
          reason: reportKind,
          private_details: reportDetails,
          turnstile_token: turnstileToken,
        }),
      });
      const data = await resp.json();
      setActionMsg(
        data?.hidden
          ? 'Display immediately hidden pending review.'
          : data?.ok
          ? 'Report submitted. Thank you.'
          : data?.error || 'Could not submit report.'
      );
      setReportTarget(null);
      setReportDetails('');
      loadDisplays();
    } catch {
      setActionMsg('Unable to submit report right now.');
    }
  }

  const center = useMemo(() => {
    if (regionScope === 'all') return [44.17, -79.35];
    if (MUNICIPALITY === 'Georgina') return [44.22, -79.35];
    return [GEO?.lat || 44.17, GEO?.lng || -79.35];
  }, [regionScope]);

  return (
    <div className="max-w-[1440px] w-full min-w-0 mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#041e30] via-[#0a2f52] to-[#1e1b4b] text-white p-6 sm:p-8 mb-6 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-black uppercase tracking-wider mb-3">
              <Sparkles className="w-4 h-4" /> Light Up York Region 2026
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight break-words">
              {regionScope === 'local' ? `${MUNICIPALITY} Christmas Lights Map` : 'York Region Christmas Lights Map'}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 mt-2 max-w-2xl">
              Discover verified holiday light displays across {SITE_NAME} and neighbouring York Region communities—free to browse, no account required.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowSubmit(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow transition"
            >
              <PlusCircle className="w-4 h-4" /> Submit a Display
            </button>
          </div>
        </div>
      </div>

      {verifyBanner && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold flex items-center justify-between gap-2">
          <span>{verifyBanner}</span>
          <button type="button" onClick={() => setVerifyBanner('')} aria-label="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      )}
      {actionMsg && (
        <div className="mb-4 p-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-sm font-semibold flex items-center justify-between gap-2">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg('')} aria-label="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => { setRegionScope('local'); setSelectedCommunity('all'); }}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
              regionScope === 'local' ? 'bg-[#00008b] text-white border-[#00008b]' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            {MUNICIPALITY} Only
          </button>
          <button
            type="button"
            onClick={() => setRegionScope('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
              regionScope === 'all' ? 'bg-[#00008b] text-white border-[#00008b]' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            All York Region
          </button>

          <select
            aria-label="Filter by community"
            value={selectedCommunity}
            onChange={(e) => setSelectedCommunity(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-white"
          >
            <option value="all">
              {regionScope === 'local' ? `In ${MUNICIPALITY}` : 'All York Region Communities'}
            </option>
            {ALL_COMMUNITIES.filter((c) => regionScope === 'all' || c.municipality === MUNICIPALITY).map((c) => (
              <option key={c.slug} value={c.slug}>{c.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by feature"
            value={selectedFeature}
            onChange={(e) => setSelectedFeature(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-white"
          >
            <option value="all">All Display Features</option>
            {FEATURE_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-3 py-2 rounded-xl text-xs font-bold border ${viewMode === 'split' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
          >
            Split
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border ${viewMode === 'map' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border ${viewMode === 'list' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
          >
            <ListIcon className="w-3.5 h-3.5" /> List ({filtered.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm mb-6">{error}</div>
      )}

      {/* Map + List Grid */}
      <div className={`relative z-0 grid gap-6 ${viewMode === 'split' ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
        {viewMode !== 'list' && (
          <div className={`${viewMode === 'split' ? 'lg:col-span-7' : ''} min-w-0`}>
            <div className="relative z-0 rounded-3xl overflow-hidden border border-slate-200 shadow-sm w-full aspect-square sm:aspect-auto sm:h-[840px] lg:h-[840px] bg-slate-100" style={{ isolation: 'isolate' }}>
              <MapContainer center={center} zoom={11} className="w-full h-full">
                <MapAutoResize viewMode={viewMode} center={center} />
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {filtered.map((d) => (
                  <Marker key={d.id} position={[d.public_lat, d.public_lon]} icon={LIGHT_ICON}>
                    <Popup>
                      <div className="min-w-[180px]">
                        <strong className="block text-sm text-slate-900">{d.title}</strong>
                        <span className="block text-xs text-slate-600 mt-0.5">{d.public_address_label}</span>
                        {d.viewing_hours && <span className="block text-xs text-slate-500 mt-1">{d.viewing_hours}</span>}
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${d.public_lat},${d.public_lon}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block mt-2 text-xs font-bold text-[#00008b] underline"
                        >
                          Directions &rarr;
                        </a>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          </div>
        )}

        {viewMode !== 'map' && (
          <div className={`${viewMode === 'split' ? 'lg:col-span-5' : ''} min-w-0 space-y-4`}>
            {loading ? (
              <div className="p-8 text-center rounded-2xl bg-white border border-slate-200 text-sm text-slate-500">
                Loading light displays...
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white border border-slate-200">
                <Sparkles className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                <h2 className="text-base font-black text-slate-900">No Approved Displays Yet</h2>
                <p className="text-xs text-slate-600 mt-1 mb-4">
                  Be the first to share a decorated home or festive street in {MUNICIPALITY}!
                </p>
                <button
                  type="button"
                  onClick={() => setShowSubmit(true)}
                  className="px-4 py-2 rounded-xl bg-[#00008b] text-white text-xs font-bold"
                >
                  Submit a Display
                </button>
              </div>
            ) : (
              filtered.map((d) => {
                const isFav = favourites.includes(d.id);
                const firstPhoto = Array.isArray(d.photos) && d.photos[0]?.url;
                return (
                  <article key={d.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm min-w-0">
                    {firstPhoto && (
                      <img
                        src={firstPhoto}
                        alt={d.photos[0]?.alt || d.title}
                        loading="lazy"
                        className="w-full h-44 object-cover rounded-xl mb-3"
                      />
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-slate-900 break-words">{d.title}</h3>
                        <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5 break-words">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-red-600" />
                          <span>{d.public_address_label}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFav(d.id)}
                        aria-label="Save to favourites"
                        className={`p-2 rounded-xl border ${isFav ? 'bg-rose-50 border-rose-200 text-rose-600' : 'border-slate-200 text-slate-400'}`}
                      >
                        <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    {d.description && <p className="text-xs text-slate-700 mt-2 break-words">{d.description}</p>}
                    {d.viewing_hours && (
                      <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {d.viewing_hours}
                      </p>
                    )}
                    {isStaleDisplay(d.last_confirmed_at) && (
                      <p className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                        <AlertTriangle className="w-3 h-3" /> Needs confirmation (14+ days)
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${d.public_lat},${d.public_lon}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00008b] text-white text-xs font-bold"
                      >
                        <Navigation className="w-3 h-3" /> Directions
                      </a>
                      <button
                        type="button"
                        onClick={() => sendConfirmation(d.id, 'still_decorated')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Still Lit ({d.confirm_count || 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => castVote(d.id, 'best_overall')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold"
                      >
                        ★ Vote ({voteCounts[d.id]?.best_overall || 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditRequestTarget(d); setEditRequestEmail(''); setEditRequestMsg(''); }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-[#00008b] border border-blue-200 text-xs font-bold"
                      >
                        Edit / Hide Address
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportTarget(d)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 text-slate-600 border border-slate-200 text-xs font-bold"
                      >
                        <Flag className="w-3 h-3" /> Report / Remove
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Driving Tour Planner & Curated Tours */}
      <div className="mt-8 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-900">Driving Tour Planner</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Export ordered stops from the current filter to Google Maps. Public road viewing only—passengers should operate phones, obey parking rules, and never block driveways.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Tour duration"
              value={tourMinutes}
              onChange={(e) => setTourMinutes(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
            >
              <option value={30}>~30 Min (up to 4 stops)</option>
              <option value={60}>~60 Min (up to 6 stops)</option>
              <option value={90}>~90 Min (up to 8 stops)</option>
              <option value={120}>~120 Min (up to 9 stops)</option>
            </select>
            {plannedTourUrl ? (
              <a
                href={plannedTourUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00008b] text-white text-xs font-black"
              >
                <Navigation className="w-3.5 h-3.5" /> Open Route in Maps
              </a>
            ) : (
              <span className="text-xs text-slate-400 font-semibold">Need 2+ displays for route</span>
            )}
          </div>
        </div>
        {tours.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tours.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-sm text-slate-900">{t.title}</div>
                <div className="text-xs text-slate-600 mt-0.5">{t.duration_minutes ? `~${t.duration_minutes} min` : 'Curated route'} &bull; {(t.stops || []).length} stops</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Community Sponsors (clearly labeled) */}
      {sponsors.length > 0 && (
        <div className="mt-6 bg-amber-50/60 rounded-3xl border border-amber-200 p-5">
          <div className="text-xs font-black uppercase tracking-wider text-amber-800 mb-3">Community Sponsors</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {sponsors.map((sp) => (
              <a
                key={sp.id}
                href={sp.link_url || '#'}
                target={sp.link_url ? '_blank' : undefined}
                rel="noopener noreferrer"
                className="block p-3 rounded-xl bg-white border border-amber-200 hover:border-amber-400 transition"
              >
                <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black uppercase mb-1">
                  Sponsored • {sp.placement.replace('_', ' ')}
                </span>
                <div className="text-sm font-black text-slate-900">{sp.business_name}</div>
                {sp.public_location && <div className="text-xs text-slate-600">{sp.public_location}</div>}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Submit Modal */}
      {showSubmit && (
        <div className="fixed inset-0 z-[2000] bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-slate-900">Submit a Christmas Light Display</h2>
              <button type="button" onClick={() => setShowSubmit(false)} aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            {submitSuccess && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold mb-3">{submitSuccess}</div>}

            <form onSubmit={handleSubmitDisplay} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Submission Type</label>
                  <select
                    value={form.nomination_kind}
                    onChange={(e) => setForm({ ...form, nomination_kind: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="homeowner">My Own Home (Homeowner)</option>
                    <option value="community">Neighbour / Street Nomination</option>
                    <option value="business">Participating Business</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Community</label>
                  <select
                    value={form.community_slug}
                    onChange={(e) => setForm({ ...form, community_slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    {ALL_COMMUNITIES.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.name} ({c.municipality})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Display Title *</label>
                <input
                  required
                  type="text"
                  maxLength={140}
                  placeholder="e.g. Winter Wonderland on The Queensway"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Street Address *</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    required
                    type="text"
                    maxLength={200}
                    placeholder="Street number and name (exact house number only shown with homeowner consent)"
                    value={form.address}
                    onChange={(e) => {
                      setForm({ ...form, address: e.target.value });
                      if (addressLookupMsg) setAddressLookupMsg(null);
                      if (submitError) setSubmitError('');
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleFindAddressOnMap}
                    disabled={addressLookingUp}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-black whitespace-nowrap cursor-pointer"
                  >
                    {addressLookingUp ? 'Searching...' : 'Find on Map'}
                  </button>
                </div>
                {addressLookupMsg && (
                  <p className={`mt-1.5 text-xs font-bold ${addressLookupMsg.tone === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}>
                    {addressLookupMsg.text}
                  </p>
                )}
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1">Optional: Click Map to Adjust Pin</span>
                <div className="relative z-0 h-44 sm:h-64 md:h-72 lg:h-80 rounded-xl overflow-hidden border border-slate-300" style={{ isolation: 'isolate' }}>
                  <MapContainer center={center} zoom={11} className="w-full h-full">
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    <PinSelector
                      position={form.pinLat ? [form.pinLat, form.pinLon] : null}
                      onSelect={(lat, lon) => {
                        setForm({ ...form, pinLat: lat, pinLon: lon });
                        setAddressLookupMsg({ tone: 'ok', text: `📍 Pin placed at ${lat.toFixed(4)}, ${lon.toFixed(4)}.` });
                        if (submitError) setSubmitError('');
                      }}
                    />
                  </MapContainer>
                </div>
                {submitError && (
                  <div role="alert" className="mt-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold">
                    {submitError}
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Viewing Hours</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={form.viewing_hours}
                    onChange={(e) => setForm({ ...form, viewing_hours: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Your Email (for verification) *</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1">Features</span>
                <div className="flex flex-wrap gap-2">
                  {FEATURE_OPTIONS.map((f) => {
                    const checked = form.features.includes(f.id);
                    return (
                      <label key={f.id} className="inline-flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm({
                              ...form,
                              features: checked ? form.features.filter((x) => x !== f.id) : [...form.features, f.id],
                            })
                          }
                        />
                        {f.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Photos (up to 3, EXIF automatically stripped)</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []).slice(0, 3);
                    setPhotoFiles(files);
                    if (files.length > 0) setSubmitPulseDismissed(false);
                  }}
                  className="text-xs"
                />
              </div>

              {form.nomination_kind === 'homeowner' && (
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consent_exact_address}
                    onChange={(e) => setForm({ ...form, consent_exact_address: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>I am the homeowner/resident and consent to publishing my street address and photos on the map.</span>
                </label>
              )}

              {TURNSTILE_SITE_KEY && <div ref={turnstileRef} />}

              <style>{`@keyframes wg-submit-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.2); } }`}</style>
              <button
                type="submit"
                disabled={submitting}
                onClick={() => setSubmitPulseDismissed(true)}
                style={photoFiles.length > 0 && !submitPulseDismissed && !submitting ? { animation: 'wg-submit-pulse 1.2s ease-in-out infinite' } : undefined}
                className="w-full py-3 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-50 text-white font-black text-sm"
              >
                {submitting ? 'Submitting...' : 'Submit Display for Review'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Report / Removal Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-[2000] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> Report or Request Removal
              </h3>
              <button type="button" onClick={() => setReportTarget(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleReportSubmit} className="space-y-3">
              <select
                value={reportKind}
                onChange={(e) => setReportKind(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="remove_homeowner">I am the homeowner — remove immediately</option>
                <option value="not_decorated">Lights are no longer up</option>
                <option value="wrong_location">Wrong pin / location</option>
              </select>
              <textarea
                rows={2}
                placeholder="Optional details..."
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-red-600 text-white text-sm font-black">
                Submit Request
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Owner Magic Link Request Modal */}
      {editRequestTarget && (
        <div className="fixed inset-0 z-[2000] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-slate-900">Edit Display or Hide Address</h3>
              <button type="button" onClick={() => setEditRequestTarget(null)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Enter the email you used when submitting <strong>{editRequestTarget.title}</strong>. We will send you a 24-hour Magic Link to edit your display or hide your exact street number.
            </p>
            <form onSubmit={handleRequestEditLink} className="space-y-3">
              <input
                type="email"
                required
                placeholder="your@email.com"
                value={editRequestEmail}
                onChange={(e) => setEditRequestEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base"
              />
              {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="min-h-[65px]" />}
              {editRequestMsg && (
                <p className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                  {editRequestMsg}
                </p>
              )}
              <button
                type="submit"
                disabled={editRequestSending}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-50 text-white text-sm font-black"
              >
                {editRequestSending ? 'Sending Magic Link...' : 'Send Magic Edit Link'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Owner Self-Edit Display Modal (via Magic Link) */}
      {ownerEditForm && (
        <div className="fixed inset-0 z-[2000] bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl my-8">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-slate-900">Edit My Light Display</h3>
              <button type="button" onClick={() => setOwnerEditForm(null)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleOwnerEditSave} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Display Title *</label>
                <input
                  type="text"
                  required
                  value={ownerEditForm.title}
                  onChange={(e) => setOwnerEditForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Viewing Hours</label>
                <input
                  type="text"
                  placeholder="e.g. Daily 5:30 PM – 10:30 PM"
                  value={ownerEditForm.viewing_hours}
                  onChange={(e) => setOwnerEditForm((p) => ({ ...p, viewing_hours: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={ownerEditForm.description}
                  onChange={(e) => setOwnerEditForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base"
                />
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ownerEditForm.hide_exact_address}
                  onChange={(e) => setOwnerEditForm((p) => ({ ...p, hide_exact_address: e.target.checked }))}
                  className="mt-0.5 w-5 h-5"
                />
                <span className="text-xs font-bold text-amber-950">
                  Hide my exact street number on the map (show street &amp; community only; current label: {ownerEditForm.public_address_label || 'Street only'})
                </span>
              </label>
              <button
                type="submit"
                disabled={ownerEditSaving}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-50 text-white text-sm font-black"
              >
                {ownerEditSaving ? 'Saving Changes...' : 'Save Display Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
