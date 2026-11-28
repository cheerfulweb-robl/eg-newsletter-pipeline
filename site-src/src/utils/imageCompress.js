/**
 * Client-side image compression: resizes and converts any image file to WebP
 * targeting <= 150 KB (default 153,600 bytes).
 */
export async function compressImageToWebP(file, { maxBytes = 150 * 1024, maxWidth = 1200 } = {}) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file.');
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode image file.'));
    el.src = dataUrl;
  });

  let width = img.width;
  let height = img.height;
  if (width > maxWidth) {
    height = Math.round(height * (maxWidth / width));
    width = maxWidth;
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const qualities = [0.84, 0.72, 0.6, 0.48, 0.36];

  let outBlob = null;
  let outDataUrl = '';

  for (let pass = 0; pass < 3; pass++) {
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const q of qualities) {
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', q));
      if (blob) {
        outBlob = blob;
        if (blob.size <= maxBytes) break;
      }
    }
    if (outBlob && outBlob.size <= maxBytes) break;
    width *= 0.75;
    height *= 0.75;
  }

  if (outBlob) {
    outDataUrl = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.readAsDataURL(outBlob);
    });
    const baseName = (file.name || 'image').replace(/\.[^.]+$/, '');
    const webpFile = new File([outBlob], `${baseName}.webp`, { type: 'image/webp' });
    return { file: webpFile, dataUrl: outDataUrl, bytes: outBlob.size };
  }

  // Fallback if browser lacks canvas.toBlob WebP support
  const fallbackUrl = canvas.toDataURL('image/webp', 0.72);
  return { file, dataUrl: fallbackUrl, bytes: file.size };
}
