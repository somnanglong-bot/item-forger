import type { IconAsset } from '../types';
import { t } from '../i18n';

const TARGET_SIZE_PX = 128;
const TARGET_MAX_BYTES = 70 * 1024; // 70 kB game recommendation
const HARD_MAX_BYTES = 1024 * 1024; // 1 MB hard limit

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

/**
 * Loads an uploaded PNG/WebP icon and optionally optimizes it to 128x128 RGBA WebP <= 70 kB.
 */
export async function processUploadedIcon(file: File, autoOptimize = true): Promise<IconAsset> {
  if (file.size > HARD_MAX_BYTES && !autoOptimize) {
    throw new Error(t('Ảnh vượt quá giới hạn 1 MB của game.', 'The image is over the 1 MB limit of the game.'));
  }

  const originalDataUrl = await readFileAsDataUrl(file);
  if (!autoOptimize || typeof document === 'undefined') {
    return {
      filename: file.name,
      dataUrl: originalDataUrl,
      sizeBytes: file.size,
      mimeType: file.type || 'image/webp',
      optimized: false,
    };
  }

  try {
    const img = await loadImage(originalDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = TARGET_SIZE_PX;
    canvas.height = TARGET_SIZE_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    // Fit centered with aspect ratio preserved on transparent RGBA canvas
    const scale = Math.min(TARGET_SIZE_PX / img.width, TARGET_SIZE_PX / img.height);
    const drawW = Math.round(img.width * scale);
    const drawH = Math.round(img.height * scale);
    const offsetX = Math.floor((TARGET_SIZE_PX - drawW) / 2);
    const offsetY = Math.floor((TARGET_SIZE_PX - drawH) / 2);

    ctx.clearRect(0, 0, TARGET_SIZE_PX, TARGET_SIZE_PX);
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // Iteratively search WebP quality so output is <= 70 kB
    let bestUrl = canvas.toDataURL('image/webp', 0.92);
    let bestBytes = estimateBase64Bytes(bestUrl);

    if (bestUrl.startsWith('data:image/webp')) {
      for (const q of [0.85, 0.78, 0.7, 0.6, 0.5, 0.42]) {
        if (bestBytes <= TARGET_MAX_BYTES) break;
        const candidate = canvas.toDataURL('image/webp', q);
        const bytes = estimateBase64Bytes(candidate);
        bestUrl = candidate;
        bestBytes = bytes;
      }

      const webpName = file.name.replace(/\.[^.]+$/, '') + '.webp';
      return {
        filename: webpName,
        dataUrl: bestUrl,
        sizeBytes: bestBytes,
        mimeType: 'image/webp',
        optimized: true,
      };
    }
  } catch {
    // Fall back to original if browser doesn't support WebP encoding
  }

  return {
    filename: file.name,
    dataUrl: originalDataUrl,
    sizeBytes: file.size,
    mimeType: file.type || 'image/png',
    optimized: false,
  };
}
