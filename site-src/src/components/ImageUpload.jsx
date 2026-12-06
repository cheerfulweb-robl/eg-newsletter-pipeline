import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, X, RefreshCw, ExternalLink, Sparkles, Lock, Unlock, Check, Star } from 'lucide-react';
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

async function uploadCompressedImage(file, fallbackDataUrl) {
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

export default function ImageUpload({
  value,
  onChange,
  label = "Photos (Optional)",
  disabled = false,
  galleryValue = [],
  onGalleryChange = null,
  maxGallery = 5,
  onSnapRead = null,
  snapReading = false,
  isAdmin = false,
  isLocked = false,
  onToggleLock = null,
  isDefaultImage = false,
  onSetDefaultImage = null,
  onAdminApproveSave = null,
  savingPhoto = false,
  photoSavedMsg = '',
}) {
  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw phone photo (auto-resized to 400px WebP)

  // Resize image client-side and auto-compress to WebP (< 150 KB target)
  const handleFileChange = async (e) => {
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
    }
  };

  const handleRemove = () => {
    onChange('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleGalleryChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !onGalleryChange) return;
    const current = Array.isArray(galleryValue) ? galleryValue : [];
    const remaining = Math.max(0, maxGallery - current.length);
    if (remaining <= 0) {
      setError(`Maximum ${maxGallery} additional gallery images allowed.`);
      e.target.value = '';
      return;
    }
    const picked = files.slice(0, remaining);
    setLoading(true);
    setError(null);
    try {
      const added = [];
      for (const file of picked) {
        if (!file.type.startsWith('image/') || file.size > MAX_FILE_BYTES) continue;
        const { file: compressedFile, dataUrl } = await compressImageToWebP(file, { maxBytes: 150 * 1024, maxWidth: 800 });
        const finalUrl = await uploadCompressedImage(compressedFile, dataUrl);
        if (finalUrl) added.push(finalUrl);
      }
      if (added.length) onGalleryChange([...current, ...added]);
    } catch (err) {
      setError(err?.message || 'Failed to process gallery image.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const openFullScreen = () => {
    if (value) {
      window.open(value, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-2 text-left">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-black uppercase tracking-wider text-gray-700">
          {label}
        </label>
        <span className="text-[11px] font-bold text-gray-500">
          Required size: 400px wide × 100% height
        </span>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={disabled || loading}
        className="hidden"
      />

      {value ? (
        <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50 flex flex-col items-center gap-4 text-left">
          <div className="relative group w-full flex justify-center">
            <img
              src={value}
              alt="Listing preview"
              onClick={openFullScreen}
              className="w-[400px] max-w-full h-full object-cover rounded-xl border border-gray-300 shadow-sm cursor-pointer hover:opacity-95 transition-opacity"
              title="Click to view full screen in new window"
            />
            <button
              type="button"
              onClick={openFullScreen}
              className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white hover:bg-black transition-colors"
              title="View full screen"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full space-y-2 text-left">
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <span className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                  String(value).startsWith('pending:')
                    ? 'bg-amber-100 text-amber-900 border-amber-200'
                    : 'bg-emerald-100 text-emerald-900 border-emerald-200'
                }`}>
                  {String(value).startsWith('pending:') ? 'Pending Admin Approval' : 'Approved Photo'}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold">
                  Pending Admin Approval
                </span>
              )}
              {isAdmin && isLocked && (
                <span className="px-2.5 py-0.5 rounded-md bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
              {isAdmin && isDefaultImage && (
                <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-900 border border-blue-200 text-[11px] font-bold inline-flex items-center gap-1">
                  <Star className="w-3 h-3" /> Default Image
                </span>
              )}
              <span className="text-[11px] text-gray-500">
                Size: 400px wide × 100% height • {isAdmin ? 'Admin controls below' : 'Display activated once approved'}
              </span>
            </div>
            <p className="text-xs text-gray-600 leading-snug">
              This image will be displayed on the full event/sale page and details modal using this exact 400px wide × 100% height presentation.
            </p>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onAdminApproveSave && (
                  <button
                    type="button"
                    onClick={onAdminApproveSave}
                    disabled={disabled || loading || savingPhoto}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-black transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingPhoto ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{savingPhoto ? 'Saving Photo...' : 'Approve & Save Photo'}</span>
                  </button>
                )}
                {onToggleLock && (
                  <button
                    type="button"
                    onClick={onToggleLock}
                    disabled={disabled || loading}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isLocked
                        ? 'bg-slate-800 border-slate-800 text-white hover:bg-slate-900'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>{isLocked ? 'Unlock Image' : 'Lock Image'}</span>
                  </button>
                )}
                {onSetDefaultImage && (
                  <button
                    type="button"
                    onClick={onSetDefaultImage}
                    disabled={disabled || loading || isDefaultImage}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isDefaultImage
                        ? 'bg-blue-50 border-blue-300 text-blue-900'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>{isDefaultImage ? 'Default Image' : 'Set as Default'}</span>
                  </button>
                )}
              </div>
            )}
            {isAdmin && photoSavedMsg && (
              <p className="text-xs font-bold text-emerald-700">{photoSavedMsg}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onSnapRead && (
                <button
                  type="button"
                  onClick={() => onSnapRead(value)}
                  disabled={disabled || loading || snapReading}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00008b] hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-black transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {snapReading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{snapReading ? 'Reading Photo...' : 'Snap & Read to Auto-Fill Form'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled || loading || (isAdmin && isLocked)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-bold hover:bg-gray-100 disabled:opacity-50 transition-colors flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Replace Photo</span>
              </button>
              <button
                type="button"
                onClick={handleRemove}
                disabled={disabled || loading || (isAdmin && isLocked)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-50 transition-colors flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            </div>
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
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-gray-800 text-white text-[9px] font-bold whitespace-nowrap">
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
            <p className="text-[11px] text-gray-500 mt-0.5">
              JPG, PNG, or WEBP up to 15 MB. Auto-resized &amp; compressed to WebP.
            </p>
          </div>
        </div>
      )}

      {onGalleryChange && (
        <div className="pt-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-gray-700">
              Additional Gallery Photos ({Array.isArray(galleryValue) ? galleryValue.length : 0}/{maxGallery} &mdash; max {maxGallery + 1} total)
            </span>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={disabled || loading || (Array.isArray(galleryValue) && galleryValue.length >= maxGallery)}
              className="px-3 py-1.5 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-bold hover:bg-gray-100 disabled:opacity-50"
            >
              + Add Gallery Photos
            </button>
            <input
              type="file"
              ref={galleryInputRef}
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleGalleryChange}
              disabled={disabled || loading}
              className="hidden"
            />
          </div>
          {Array.isArray(galleryValue) && galleryValue.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {galleryValue.map((src, idx) => (
                <div key={idx} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-100 aspect-square">
                  <img src={src} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => onGalleryChange(galleryValue.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                    aria-label="Remove gallery photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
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
