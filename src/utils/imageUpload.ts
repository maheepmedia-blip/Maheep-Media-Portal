const DIRECT_PASSTHROUGH_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|avif|bmp|heic|heif)$/i;
const MAX_PASSTHROUGH_BYTES = 1.8 * 1024 * 1024;
const MAX_OUTPUT_DIMENSION = 1800;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Browser could not decode this image format. Please use PNG, JPG, or WEBP.'));
    img.src = src;
  });
}

function approximateDecodedBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  return Math.floor(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

export async function prepareImageDataUrlForUpload(file: File): Promise<string> {
  const mime = (file.type || '').toLowerCase();
  const isImage = mime.startsWith('image/') || IMAGE_EXT_REGEX.test(file.name || '');
  if (!isImage) {
    throw new Error('Please choose an image file (PNG, JPG, WEBP, or GIF).');
  }
  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) {
    throw new Error('SVG files are not allowed for security reasons. Please upload PNG, JPG, or WEBP.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Image file is larger than 25 MB. Please choose a smaller image.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Small standard web images (including animated GIFs / small transparent PNGs) upload untouched
  if (file.size <= MAX_PASSTHROUGH_BYTES && DIRECT_PASSTHROUGH_TYPES.has(mime)) {
    return rawDataUrl;
  }

  // Resize/compress oversized or non-standard raster images smoothly via canvas
  const img = await loadImageElement(rawDataUrl);
  const srcWidth = img.naturalWidth || img.width || 1200;
  const srcHeight = img.naturalHeight || img.height || 800;
  const scale = Math.min(1, MAX_OUTPUT_DIMENSION / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Prefer WebP (supports transparency & high compression), fallback cleanly to JPEG
  let encoded = canvas.toDataURL('image/webp', 0.86);
  if (!encoded.startsWith('data:image/webp') || approximateDecodedBytes(encoded) > 4 * 1024 * 1024) {
    encoded = canvas.toDataURL('image/jpeg', 0.85);
  }
  if (approximateDecodedBytes(encoded) > 5 * 1024 * 1024) {
    encoded = canvas.toDataURL('image/jpeg', 0.72);
  }
  return encoded;
}

export async function parseUploadResponse(res: Response): Promise<{ url: string }> {
  const text = await res.text();
  let json: { url?: string; error?: string } = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(res.ok ? 'Invalid server upload response.' : `Upload failed (HTTP ${res.status}).`);
  }
  if (!res.ok || !json.url) {
    throw new Error(json.error || `Upload failed (HTTP ${res.status}).`);
  }
  return { url: json.url };
}
