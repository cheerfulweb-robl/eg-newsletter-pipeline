// LOCKED FORM: All public, business portal, and admin forms (including sortable photo gallery) are locked from accidental changes.
// You MUST ask for explicit user permission before making any future edits to this file.
import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  X,
  RefreshCw,
  ExternalLink,
  Sparkles,
  Lock,
  Unlock,
  Check,
  Star,
  ArrowLeft,
  ArrowRight,
  Plus,
} from 'lucide-react';
import { compressImageToWebP } from '../utils/imageCompress';
import { supabase } from '../supabaseClient';

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export async function uploadCompressedImage(file, fallbackDataUrl) {
  if (!file || !supabase) return fallbackDataUrl;
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'webp';
  const objectPath = `submissions/${makeUuid()}.${ext}`;
  const { error } = await supabase.storage
    .from('event-images')
    .upload(objectPath, file, { contentType: file.type || 'image/webp', cacheControl: '31536000' });
  if (error) return fallbackDataUrl;
  const { data } = supabase.storage.from('event-images').getPublicUrl(objectPath);
  return data?.publicUrl || fallbackDataUrl;
}

function normalizePhotoList(primary, gallery, maxTotal) {
  const seen = new Set();
  const out = [];
  const raw = [primary, ...(Array.isArray(gallery) ? gallery : [])];
  for (const item of raw) {
    const s = String(item || '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxTotal) break;
  }
  return out;
}

export default function ImageUpload({
  value,
  onChange,
  label = 'Photos (Optional)',
  disabled = false,
  galleryValue = [],
  onGalleryChange = null,
  onAllPhotosChange = null,
  maxGallery = 6,
  onSnapRead = null,
  snapReading = false,
  isAdmin = false,
  isLocked = false,
  onToggleLock = null,
  defaultImageUrl = '',
  isDefaultImage = false,
  onSetDefaultImage = null,
  onSelectDefaultImage = null,
  onAdminApproveSave = null,
  savingPhoto = false,
  photoSavedMsg = '',
}) {
  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);

  const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw phone photo (auto-resized to WebP)
  const isUnifiedGallery = Boolean(onGalleryChange || onAllPhotosChange);
  const maxTotal = Math.max(1, maxGallery + 1);

  const allPhotos = useMemo(
    () => (isUnifiedGallery ? normalizePhotoList(value, galleryValue, maxTotal) : value ? [value] : []),
    [isUnifiedGallery, value, galleryValue, maxTotal]
  );

  const commitPhotos = (nextList) => {
    const deduped = normalizePhotoList(nextList[0] || '', nextList.slice(1), maxTotal);
    const nextPrimary = deduped[0] || '';
    const nextRest = deduped.slice(1);
    if (onAllPhotosChange) {
      onAllPhotosChange(nextPrimary, nextRest);
    } else {
      onChange(nextPrimary);
      if (onGalleryChange) onGalleryChange(nextRest);
    }
  };

  // Single-image mode file change (used by Advertise.jsx and single-slot uploads)
  const handleSingleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError('Image file size must be 15 MB or smaller.');
      e.target.value = '';
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { file: compressedFile, dataUrl } = await compressImageToWebP(file, { maxBytes: 150 * 1024, maxWidth: 800 });
      const finalUrl = await uploadCompressedImage(compressedFile, dataUrl);
      onChange(finalUrl);
    } catch (err) {
      setError(err?.message || 'Failed to process image file.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  // Unified gallery mode: ALWAYS appends new photos without overwriting or removing existing photos
  const handleAddGalleryFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = Math.max(0, maxTotal - allPhotos.length);
    if (remaining <= 0) {
      setError(`Maximum ${maxTotal} photos allowed. Remove one before adding another.`);
      e.target.value = '';
      return;
    }
    const picked = files.slice(0, remaining);
    setLoading(true);
    setError(null);
    try {
      const added = [];
      for (const file of picked) {
        if (!file.type.startsWith('image/')) {
          setError('Only JPG, PNG, or WEBP image files are supported.');
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          setError('Each image must be 15 MB or smaller.');
          continue;
        }
        const { file: compressedFile, dataUrl } = await compressImageToWebP(file, { maxBytes: 150 * 1024, maxWidth: 800 });
        const finalUrl = await uploadCompressedImage(compressedFile, dataUrl);
        if (finalUrl) added.push(finalUrl);
      }
      if (added.length) {
        commitPhotos([...allPhotos, ...added]);
      }
    } catch (err) {
      setError(err?.message || 'Failed to process image file.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const movePhoto = (fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= allPhotos.length || toIdx >= allPhotos.length) return;
    if (isAdmin && isLocked && (fromIdx === 0 || toIdx === 0)) {
      setError('Unlock the primary image before changing position #1.');
      return;
    }
    setError(null);
    const next = [...allPhotos];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    commitPhotos(next);
  };

  const makePrimary = (idx) => {
    if (idx <= 0 || idx >= allPhotos.length) return;
    if (isAdmin && isLocked) {
      setError('Unlock the primary image before changing which photo is #1 Primary.');
      return;
    }
    setError(null);
    const next = [...allPhotos];
    const [chosen] = next.splice(idx, 1);
    next.unshift(chosen);
    commitPhotos(next);
  };

  const removePhotoAt = (idx) => {
    if (idx < 0 || idx >= allPhotos.length) return;
    if (isAdmin && isLocked && idx === 0) {
      setError('Unlock the primary image before removing photo #1.');
      return;
    }
    setError(null);
    const removed = allPhotos[idx];
    const next = allPhotos.filter((_, i) => i !== idx);
    commitPhotos(next);
    if (onSelectDefaultImage && defaultImageUrl && removed === defaultImageUrl) {
      onSelectDefaultImage('');
    }
  };

  const handleRemoveSingle = () => {
    onChange('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openFullScreen = (src) => {
    const target = src || value;
    if (target) window.open(target, '_blank', 'noopener,noreferrer');
  };

  // Unified Sortable Gallery Mode (Events, Dining, Sales, Businesses)
  if (isUnifiedGallery) {
    const primaryPhoto = allPhotos[0] || '';
    const effectiveDefault = defaultImageUrl || (isDefaultImage ? primaryPhoto : '');

    return (
      <div className="space-y-3 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-black uppercase tracking-wider text-gray-700">
            {label}
          </label>
          <span className="text-xs font-bold text-gray-500">
            {allPhotos.length} / {maxTotal} photos • #1 is Primary Display Image
          </span>
        </div>

        <input
          type="file"
          ref={galleryInputRef}
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleAddGalleryFiles}
          disabled={disabled || loading}
          className="hidden"
        />

        {primaryPhoto ? (
          <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50 flex flex-col items-center gap-4 text-left">
            <div className="relative group w-full flex justify-center">
              <img
                src={primaryPhoto}
                alt="Primary listing preview"
                onClick={() => openFullScreen(primaryPhoto)}
                className="w-[400px] max-w-full h-full object-cover rounded-xl border border-gray-300 shadow-sm cursor-pointer hover:opacity-95 transition-opacity"
                title="Click to view full screen in new window"
              />
              <span className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-[#00008b] text-white text-xs font-black shadow">
                #1 Primary
              </span>
              <button
                type="button"
                onClick={() => openFullScreen(primaryPhoto)}
                className="absolute bottom-2 right-2 p-2 rounded-lg bg-black/70 text-white hover:bg-black transition-colors"
                title="View full screen"
                aria-label="View primary photo full screen"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full space-y-2 text-left">
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin ? (
                  <span className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${
                    String(primaryPhoto).startsWith('pending:')
                      ? 'bg-amber-100 text-amber-900 border-amber-200'
                      : 'bg-emerald-100 text-emerald-900 border-emerald-200'
                  }`}>
                    {String(primaryPhoto).startsWith('pending:') ? 'Pending Admin Approval' : 'Approved Photo'}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold">
                    Pending Admin Approval
                  </span>
                )}
                {isAdmin && isLocked && (
                  <span className="px-2.5 py-0.5 rounded-md bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Primary Locked
                  </span>
                )}
                {effectiveDefault && effectiveDefault === primaryPhoto && (
                  <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-900 border border-blue-200 text-xs font-bold inline-flex items-center gap-1">
                    <Star className="w-3 h-3" /> Default Image
                  </span>
                )}
              </div>

              <p className="text-xs text-gray-600 leading-snug">
                All uploaded images live in the sortable gallery below. Photo <strong>#1</strong> is your primary display image. Adding or scanning new photos never replaces existing ones.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={disabled || loading || allPhotos.length >= maxTotal}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#00008b] bg-white hover:bg-blue-50 disabled:opacity-50 text-[#00008b] text-xs font-black transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>{loading ? 'Uploading...' : 'Add Photos'}</span>
                </button>
                {isAdmin && onAdminApproveSave && (
                  <button
                    type="button"
                    onClick={onAdminApproveSave}
                    disabled={disabled || loading || savingPhoto}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-black transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingPhoto ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{savingPhoto ? 'Saving Photos...' : 'Approve & Save Photos'}</span>
                  </button>
                )}
                {isAdmin && onToggleLock && (
                  <button
                    type="button"
                    onClick={onToggleLock}
                    disabled={disabled || loading}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      isLocked
                        ? 'bg-slate-800 border-slate-800 text-white hover:bg-slate-900'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>{isLocked ? 'Unlock Primary' : 'Lock Primary'}</span>
                  </button>
                )}
                {onSnapRead && (
                  <button
                    type="button"
                    onClick={() => onSnapRead(primaryPhoto)}
                    disabled={disabled || loading || snapReading}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-black transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {snapReading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{snapReading ? 'Reading Photo...' : 'Snap & Read Primary'}</span>
                  </button>
                )}
              </div>

              {isAdmin && photoSavedMsg && (
                <p className="text-xs font-bold text-emerald-700">{photoSavedMsg}</p>
              )}
            </div>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload photos to gallery"
            onClick={() => galleryInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                galleryInputRef.current?.click();
              }
            }}
            className="border-2 border-dashed border-gray-300 hover:border-[#00008b] focus:outline-none focus:ring-2 focus:ring-[#00008b] bg-white hover:bg-blue-50/30 rounded-2xl p-4 sm:p-5 cursor-pointer transition-all flex flex-col sm:flex-row items-center gap-4 text-left"
          >
            <div className="relative shrink-0">
              <img
                src="/placeholder-500x500.jpg"
                alt="Default listing preview"
                className="w-20 h-20 sm:w-24 sm:h-24 aspect-square object-cover rounded-xl border border-gray-200 shadow-sm"
              />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-gray-800 text-white text-xs font-bold whitespace-nowrap">
                Default
              </span>
            </div>
            <div className="flex-1 text-center sm:text-left">
              <p className="text-sm font-black text-gray-900 flex items-center justify-center sm:justify-start gap-1.5">
                {loading ? <RefreshCw className="w-4 h-4 animate-spin text-[#00008b]" /> : <Camera className="w-4 h-4 text-[#00008b]" />}
                <span>{loading ? 'Processing photos...' : 'Add Photos to Gallery (Optional)'}</span>
              </p>
              <p className="text-xs font-bold text-[#00008b] mt-1">
                Upload 1 to {maxTotal} photos. Reorder them anytime and pick which one is Primary (#1) or Default.
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                JPG, PNG, or WEBP up to 15 MB. Auto-resized &amp; compressed to WebP.
              </p>
            </div>
          </div>
        )}

        {/* Unified Sortable Photo Gallery Grid */}
        {allPhotos.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-gray-700">
                Gallery Display Order ({allPhotos.length}/{maxTotal}) — Drag or use arrows to sort
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {allPhotos.map((src, idx) => {
                const isPrimary = idx === 0;
                const isDef = Boolean(effectiveDefault && effectiveDefault === src);
                const lockProtected = isAdmin && isLocked && isPrimary;
                return (
                  <div
                    key={`${src.slice(0, 64)}-${idx}`}
                    draggable={!disabled && !lockProtected}
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragIdx !== null && dragIdx !== idx) movePhoto(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    onDragEnd={() => setDragIdx(null)}
                    className={`rounded-2xl border-2 bg-white overflow-hidden transition-all ${
                      isPrimary
                        ? 'border-[#00008b] ring-2 ring-[#00008b]/20'
                        : dragIdx === idx
                        ? 'border-blue-400 opacity-70'
                        : 'border-gray-200'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-gray-100 overflow-hidden">
                      <img
                        src={src}
                        alt={`Gallery photo ${idx + 1}`}
                        onClick={() => openFullScreen(src)}
                        className="w-full h-full object-cover cursor-pointer"
                      />
                      <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-xs font-black shadow ${
                        isPrimary ? 'bg-[#00008b] text-white' : 'bg-black/75 text-white'
                      }`}>
                        {isPrimary ? '#1 Primary' : `#${idx + 1}`}
                      </span>
                      {isDef && (
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-blue-700 text-white text-xs font-black shadow inline-flex items-center gap-1">
                          <Star className="w-3 h-3" /> Default
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removePhotoAt(idx)}
                        disabled={disabled || loading || lockProtected}
                        className="absolute top-2 right-2 min-w-[36px] min-h-[36px] rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
                        aria-label={`Remove photo ${idx + 1}`}
                        title={lockProtected ? 'Unlock primary image to remove' : 'Remove photo'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-2.5 space-y-2 bg-slate-50 border-t border-gray-200">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, idx - 1)}
                            disabled={disabled || idx === 0 || (isAdmin && isLocked && idx === 1)}
                            className="min-w-[44px] min-h-[44px] rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 text-gray-800 flex items-center justify-center cursor-pointer"
                            aria-label={`Move photo ${idx + 1} earlier`}
                            title="Move left / earlier"
                          >
                            <ArrowLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, idx + 1)}
                            disabled={disabled || idx === allPhotos.length - 1 || lockProtected}
                            className="min-w-[44px] min-h-[44px] rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 text-gray-800 flex items-center justify-center cursor-pointer"
                            aria-label={`Move photo ${idx + 1} later`}
                            title="Move right / later"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>

                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => makePrimary(idx)}
                            disabled={disabled || (isAdmin && isLocked)}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[#00008b] hover:bg-blue-900 disabled:opacity-40 text-white text-xs font-black cursor-pointer"
                            title="Make this the #1 Primary photo (previous primary stays in gallery)"
                          >
                            Make Primary
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(onSelectDefaultImage || (onSetDefaultImage && isPrimary)) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectDefaultImage) {
                                onSelectDefaultImage(isDef ? '' : src);
                              } else if (onSetDefaultImage) {
                                onSetDefaultImage(src);
                              }
                            }}
                            disabled={disabled || loading}
                            className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                              isDef
                                ? 'bg-blue-50 border-blue-400 text-blue-900'
                                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" />
                            <span>{isDef ? 'Default' : 'Set Default'}</span>
                          </button>
                        )}
                        {onSnapRead && (
                          <button
                            type="button"
                            onClick={() => onSnapRead(src)}
                            disabled={disabled || loading || snapReading}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-[#00008b] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Read text from this photo to auto-fill details without changing primary photo"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Read Info</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs font-bold text-rose-600 mt-1" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  // Single-Image Upload Mode (Advertise.jsx and other single-image slots)
  return (
    <div className="space-y-2 text-left">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-black uppercase tracking-wider text-gray-700">
          {label}
        </label>
        <span className="text-xs font-bold text-gray-500">
          Required size: 400px wide × 100% height
        </span>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/webp"
        onChange={handleSingleFileChange}
        disabled={disabled || loading}
        className="hidden"
      />

      {value ? (
        <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50 flex flex-col items-center gap-4 text-left">
          <div className="relative group w-full flex justify-center">
            <img
              src={value}
              alt="Listing preview"
              onClick={() => openFullScreen(value)}
              className="w-[400px] max-w-full h-full object-cover rounded-xl border border-gray-300 shadow-sm cursor-pointer hover:opacity-95 transition-opacity"
              title="Click to view full screen in new window"
            />
            <button
              type="button"
              onClick={() => openFullScreen(value)}
              className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white hover:bg-black transition-colors"
              title="View full screen"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1 w-full">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || loading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-bold hover:bg-gray-100 disabled:opacity-50 transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Replace Photo</span>
            </button>
            <button
              type="button"
              onClick={handleRemoveSingle}
              disabled={disabled || loading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-50 transition-colors flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload custom photo"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className="border-2 border-dashed border-gray-300 hover:border-[#00008b] focus:outline-none focus:ring-2 focus:ring-[#00008b] bg-white hover:bg-blue-50/30 rounded-2xl p-4 sm:p-5 cursor-pointer transition-all flex flex-col sm:flex-row items-center gap-4 text-left"
        >
          <div className="relative shrink-0">
            <img
              src="/placeholder-500x500.jpg"
              alt="Default listing preview"
              className="w-20 h-20 sm:w-24 sm:h-24 aspect-square object-cover rounded-xl border border-gray-200 shadow-sm"
            />
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-gray-800 text-white text-xs font-bold whitespace-nowrap">
              Default
            </span>
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm font-black text-gray-900 flex items-center justify-center sm:justify-start gap-1.5">
              {loading ? <RefreshCw className="w-4 h-4 animate-spin text-[#00008b]" /> : <Camera className="w-4 h-4 text-[#00008b]" />}
              <span>{loading ? 'Processing photo...' : 'Upload Custom Photo(s) (Optional)'}</span>
            </p>
            <p className="text-xs font-bold text-[#00008b] mt-1">
              Default image is shown if none uploaded. Custom uploads resize to 400px wide (preserving ratio).
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              JPG, PNG, or WEBP up to 15 MB. Auto-resized &amp; compressed to WebP.
            </p>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-bold text-rose-600 mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
