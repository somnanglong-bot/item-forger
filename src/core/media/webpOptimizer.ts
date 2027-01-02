import type { IconAsset } from '../types';
import { t } from '../i18n';

const TARGET_SIZE_PX = 128;
const TARGET_MAX_BYTES = 70 * 1024; // 70 kB game recommendation
/** Largest image that can be chosen. AI image tools often export PNGs of 4 to 10 MB. */
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
/** Largest image put in a mod: the game warns on its Mods screen about images over 1 MB. */
export const EXPORT_MAX_BYTES = 1024 * 1024;
/** Longest sides and webp qualities tried, in order, until a large image fits EXPORT_MAX_BYTES. */
const FIT_SIDES_PX = [2048, 1024, 512];
const FIT_QUALITIES = [0.92, 0.8];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t('Không đọc được ảnh này.', 'This image cannot be read.')));
    img.src = src;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.split(',')[1] || '';
  return Math.floor((base64.length * 3) / 4);
}

/** Draws the image on a transparent canvas of the given size, centered, with its proportions kept. */
function drawOn(img: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  // Large images are scaled down a lot; the default smoothing leaves jagged edges
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.min(width / img.width, height / img.height);
  const drawW = Math.round(img.width * scale);
  const drawH = Math.round(img.height * scale);
  ctx.drawImage(img, Math.floor((width - drawW) / 2), Math.floor((height - drawH) / 2), drawW, drawH);
  return canvas;
}

/** Encodes as webp. Browsers that cannot write webp return a png instead, and the asset says so. */
function encode(canvas: HTMLCanvasElement, quality: number, name: string, optimized: boolean): IconAsset {
  const dataUrl = canvas.toDataURL('image/webp', quality);
  const ext = dataUrl.startsWith('data:image/webp') ? 'webp' : 'png';
  return {
    filename: `${name.replace(/\.[^.]+$/, '')}.${ext}`,
    dataUrl,
    sizeBytes: estimateBase64Bytes(dataUrl),
    mimeType: `image/${ext}`,
    optimized,
  };
}

/** 128x128, at the best quality of at most 70 kB. */
function shrinkToIcon(img: HTMLImageElement, name: string): IconAsset {
  const canvas = drawOn(img, TARGET_SIZE_PX, TARGET_SIZE_PX);
  let icon = encode(canvas, 0.92, name, true);
  for (const q of [0.85, 0.78, 0.7, 0.6, 0.5, 0.42]) {
    if (icon.sizeBytes <= TARGET_MAX_BYTES) break;
    icon = encode(canvas, q, name, true);
  }
  return icon;
}

/** Keeps the image as large as it can be within EXPORT_MAX_BYTES. */
function fitForExport(img: HTMLImageElement, name: string): IconAsset | null {
  const longest = Math.max(img.width, img.height);
  for (const side of FIT_SIDES_PX) {
    const scale = Math.min(1, side / longest);
    const canvas = drawOn(img, Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale)));
    for (const q of FIT_QUALITIES) {
      const icon = encode(canvas, q, name, false);
      if (icon.sizeBytes <= EXPORT_MAX_BYTES) return icon;
    }
  }
  return null;
}

/**
 * Loads an uploaded image of at most 10 MB. With `autoOptimize` it becomes a 128x128 webp of at most 70 kB.
 * Without it the file is kept as it is, unless it is over 1 MB: then it is converted to fit.
 */
export async function processUploadedIcon(file: File, autoOptimize = true): Promise<IconAsset> {
  if (file.size > UPLOAD_MAX_BYTES) {
    throw new Error(t('Ảnh vượt quá 10 MB.', 'The image is over 10 MB.'));
  }

  const originalDataUrl = await readFileAsDataUrl(file);
  const original: IconAsset = {
    filename: file.name,
    dataUrl: originalDataUrl,
    sizeBytes: file.size,
    mimeType: file.type || 'image/png',
    optimized: false,
  };
  const fits = file.size <= EXPORT_MAX_BYTES;
  if (fits && !autoOptimize) return original;

  try {
    const img = await loadImage(originalDataUrl);
    const icon = autoOptimize ? shrinkToIcon(img, file.name) : fitForExport(img, file.name);
    if (icon) return icon;
  } catch {
    // Handled below: a file that fits is kept as it is
  }
  if (fits) return original;
  throw new Error(
    t('Không thu nhỏ được ảnh này xuống 1 MB. Hãy thử ảnh khác.', 'This image could not be reduced to 1 MB. Try another image.'),
  );
}
